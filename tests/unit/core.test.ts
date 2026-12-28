import { describe, expect, it } from 'vitest';
import { analyse, pickMetric, sortVideos, toCsv, toJson } from '../../src/shared/analytics';
import { parseBookmarkFile, parseTags, timeFromHash } from '../../src/shared/bookmarks';
import { extractVideos, mergeVideo, sourceFromUrl } from '../../src/shared/extract';
import { matchKeyword, skipReason } from '../../src/shared/filter';
import { buildFilename, compactNumber, safeFilename } from '../../src/shared/format';
import { comboFromEvent, formatCombo } from '../../src/shared/hotkeys';
import { bestVariant, isMediaUrl, sniffExtension } from '../../src/shared/media';
import { DEFAULTS, clampSpeed, mergeSettings } from '../../src/shared/settings';
import { parseGoogle, shouldTranslateQuery } from '../../src/shared/translate';
import type { VideoMeta } from '../../src/shared/types';
import { awemeItem, tiktokItem } from '../fixtures';

const make = (id: string, views: number | null, likes = 10, extra: Partial<VideoMeta> = {}): VideoMeta => ({
  ...extractVideos(tiktokItem(), 'tiktok')[0]!,
  id,
  stats: { views, likes, comments: 1, shares: 1, saves: 1 },
  ...extra,
});

describe('extractVideos', () => {
  it('reads a TikTok item and never uses the watermarked address', () => {
    const [v] = extractVideos({ itemList: [tiktokItem()] }, 'tiktok');
    expect(v).toMatchObject({ kind: 'video', platform: 'tiktok', stats: { views: 17400000, likes: 53300 } });
    expect(v!.videos.flatMap((x) => x.urls).join()).not.toContain('watermarked');
    expect(v!.url).toBe('https://www.tiktok.com/@tiktok/video/7721872116257328414');
  });
  it('reads a Douyin item, hides fake zero views and strips playwm', () => {
    const [v] = extractVideos({ aweme_list: [awemeItem()] }, 'douyin');
    expect(v!.stats.views).toBeNull();
    expect(v!.duration).toBe(98.918);
    expect(v!.videos.every((x) => x.urls.every((u) => !u.includes('playwm')))).toBe(true);
  });
  it('reads Douyin images and Live Photos', () => {
    const [v] = extractVideos(awemeItem({
      images: [{
        url_list: ['https://p3.douyinpic.com/a.webp'], download_url_list: ['https://p3.douyinpic.com/wm.webp'],
        video: { play_addr: { url_list: ['https://v26-web.douyinvod.com/live.mp4'] } },
      }],
    }), 'douyin');
    expect(v).toMatchObject({ kind: 'images', url: 'https://www.douyin.com/note/7708349458370530569' });
    expect(v!.images).toEqual([{ urls: ['https://p3.douyinpic.com/a.webp'], liveUrls: ['https://v26-web.douyinvod.com/live.mp4'] }]);
  });
  it('survives junk', () => {
    expect(extractVideos({ a: [null, 1, { id: 'x' }] }, 'tiktok')).toEqual([]);
  });
  it('keeps known media when a partial record arrives later', () => {
    const [full] = extractVideos(awemeItem(), 'douyin');
    const [partial] = extractVideos(awemeItem({ video: { play_addr: null, bit_rate: null }, statistics: { digg_count: 200 } }), 'douyin');
    const merged = mergeVideo(full, partial!);
    expect(merged.videos).toEqual(full!.videos);
    expect(merged.stats).toMatchObject({ likes: 200, comments: 7 });
  });
  it('classifies list endpoints', () => {
    expect(sourceFromUrl('https://www.tiktok.com/api/post/item_list/?x=1')).toBe('post');
    expect(sourceFromUrl('https://www-hj.douyin.com/aweme/v1/web/aweme/post/?x=1')).toBe('post');
    expect(sourceFromUrl('/aweme/v1/web/aweme/favorite/?x=1')).toBe('liked');
    expect(sourceFromUrl('https://www-hj.douyin.com/aweme/v1/web/aweme/detail/')).toBe('other');
    expect(sourceFromUrl('https://www.tiktok.com/static/app.js')).toBeNull();
  });
});

describe('analytics', () => {
  const channel = [make('a', 100), make('b', 100), make('c', 100), make('d', 900)];
  it('finds outliers against the average', () => {
    const s = analyse(channel, 2);
    expect(s).toMatchObject({ metric: 'views', average: 300, median: 100 });
    expect([...s.outliers]).toEqual([['d', 3]]);
  });
  it('falls back to likes and ignores tiny samples', () => {
    expect(pickMetric([make('a', null), make('b', null)])).toBe('likes');
    expect(analyse([make('a', 1), make('b', 99)], 1.5).outliers.size).toBe(0);
    expect(analyse([], 2).average).toBe(0);
  });
  it('sorts with unknown values last in both directions', () => {
    const v = [make('n', null), make('l', 1), make('h', 9)];
    expect(sortVideos(v, { key: 'views', dir: 'desc' }).map((x) => x.id)).toEqual(['h', 'l', 'n']);
    expect(sortVideos(v, { key: 'views', dir: 'asc' }).map((x) => x.id)).toEqual(['l', 'h', 'n']);
  });
  it('escapes CSV and blocks formulas from captions', () => {
    const csv = toCsv([make('a', 5, 1, { caption: '=HYPERLINK("x"),\nhi' })]);
    expect(csv.startsWith('\ufeffid,platform')).toBe(true);
    expect(csv).toContain(`"'=HYPERLINK(""x""),\nhi"`);
    expect(JSON.parse(toJson([make('a', 5)]))[0]).toMatchObject({ id: 'a', views: 5 });
  });
});

describe('filter', () => {
  const [v] = extractVideos(tiktokItem({ isAd: true, desc: 'Mua Ngay hôm nay' }), 'tiktok');
  it('explains why an item is skipped', () => {
    expect(skipReason(v!, DEFAULTS.filter)).toBe('quảng cáo');
    expect(skipReason(v!, { ...DEFAULTS.filter, ads: false })).toBeNull();
    expect(skipReason(v!, { ...DEFAULTS.filter, ads: false, keywords: ['mua ngay'] })).toContain('mua ngay');
  });
  it('matches decomposed Vietnamese and ignores blanks', () => {
    expect(matchKeyword('Giảm giá'.normalize('NFD'), ['giảm GIÁ'])).toBe('giảm GIÁ');
    expect(matchKeyword('abc', [' '])).toBeNull();
  });
});

describe('media', () => {
  it('only accepts the sites own CDNs', () => {
    expect(isMediaUrl('https://v16-webapp-prime.tiktok.com/x')).toBe(true);
    expect(isMediaUrl('https://eviltiktok.com/x')).toBe(false);
    expect(isMediaUrl('http://www.tiktok.com/x')).toBe(false);
    expect(isMediaUrl('javascript:alert(1)')).toBe(false);
  });
  it('picks the largest variant, H.264 first when asked', () => {
    const v = make('a', 1, 1, { videos: [
      { urls: ['a'], width: 720, height: 1280, bitrate: 1, codec: 'h264' },
      { urls: ['b'], width: 1080, height: 1920, bitrate: 1, codec: 'other' },
    ] });
    expect(bestVariant(v, true)!.urls).toEqual(['a']);
    expect(bestVariant(v, false)!.urls).toEqual(['b']);
  });
  it('sniffs extensions', () => {
    const ftyp = new TextEncoder().encode('\0\0\0\x18ftypisom');
    expect(sniffExtension(ftyp, 'video')).toBe('mp4');
    expect(sniffExtension(ftyp, 'audio')).toBe('m4a');
    expect(sniffExtension(new Uint8Array([0xff, 0xd8, 0xff]), 'image')).toBe('jpg');
    expect(sniffExtension(new TextEncoder().encode('<!DOCTYPE html>'), 'video')).toBeNull();
  });
});

describe('small helpers', () => {
  it('file names', () => {
    expect(safeFilename('a/b:c*?"<>|. ')).toBe('a b c');
    expect(safeFilename('***')).toBe('video');
    expect(buildFilename('{author}_{id}_{nope}', make('9', 1))).toBe('tiktok_9_');
  });
  it('numbers', () => {
    expect([999, 1000, 17400000, 474e6, null].map(compactNumber)).toEqual(['999', '1K', '17.4M', '474M', '–']);
  });
  it('hotkeys', () => {
    const key = { ctrlKey: false, altKey: false, shiftKey: true, metaKey: false };
    expect(comboFromEvent({ ...key, code: 'KeyA' })).toBe('Shift+KeyA');
    expect(comboFromEvent({ ...key, code: 'ShiftLeft' })).toBeNull();
    expect(formatCombo('Shift+Period')).toBe('Shift + .');
  });
  it('settings', () => {
    expect(clampSpeed(9)).toBe(3);
    expect(clampSpeed(NaN)).toBe(1);
    expect(mergeSettings({ player: { speed: 1.5 } }).player).toEqual({ ...DEFAULTS.player, speed: 1.5 });
    expect(mergeSettings(undefined)).toEqual(DEFAULTS);
  });
  it('bookmarks', () => {
    expect(parseTags('#Nấu ăn, nấu ăn, , mẹo')).toEqual(['nấu ăn', 'mẹo']);
    expect(timeFromHash('#tu-t=12.5')).toBe(12.5);
    expect(timeFromHash('#x')).toBeNull();
    expect(parseBookmarkFile('[{"id":"1","url":"javascript:alert(1)"},{"id":"2","url":"https://www.douyin.com/video/1"}]')).toHaveLength(1);
  });
  it('translation', () => {
    expect(parseGoogle([[['Xin ', '你'], ['chào', '好']]])).toBe('Xin chào');
    expect(() => parseGoogle({})).toThrow();
    expect(shouldTranslateQuery('món ăn')).toBe(true);
    expect(shouldTranslateQuery('美食 vlog')).toBe(false);
    expect(shouldTranslateQuery('123')).toBe(false);
  });
});
