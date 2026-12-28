import { isMediaUrl } from './media';
import type { ImageAsset, ListSource, Platform, VideoMeta, VideoVariant } from './types';

// The sites' responses are undocumented and change often, so every read here tolerates missing fields.
type Raw = Record<string, any>;

const isObject = (v: unknown): v is Raw => !!v && typeof v === 'object' && !Array.isArray(v);
const list = (v: unknown): any[] => (Array.isArray(v) ? v : []);
const text = (v: unknown) => (typeof v === 'string' ? v : typeof v === 'number' ? String(v) : '');
const num = (v: unknown): number | null => {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
};
const urls = (...values: unknown[]) => [...new Set(values.flat().filter(isMediaUrl))];

export function sourceFromUrl(url: string): ListSource | null {
  let path: string;
  try {
    path = new URL(url, 'https://www.tiktok.com').pathname;
  } catch {
    return null;
  }
  if (/\/api\/post\/item_list|\/aweme\/post\b/.test(path)) return 'post';
  if (/\/api\/favorite\/item_list|\/aweme\/favorite\b/.test(path)) return 'liked';
  if (/\/api\/.*(item|search|detail|recommend|feed|explore|related)|\/aweme\/v\d\/web\//.test(path)) return 'other';
  return null;
}

function fromTikTok(o: Raw): VideoMeta {
  const video: Raw = isObject(o.video) ? o.video : {};
  // statsV2 holds strings and stays exact when the numbers in stats are rounded.
  const stats: Raw = { ...o.stats, ...o.statsV2 };
  const handle = text(o.author?.uniqueId ?? o.author);
  const width = num(video.width) ?? 0;
  const height = num(video.height) ?? 0;
  const codecOf = (name: unknown): VideoVariant['codec'] => (/h264|avc/i.test(text(name)) ? 'h264' : 'other');

  const variants: VideoVariant[] = list(video.bitrateInfo).map((b: Raw) => ({
    urls: urls(list(b.PlayAddr?.UrlList)),
    width: num(b.PlayAddr?.Width) ?? width,
    height: num(b.PlayAddr?.Height) ?? height,
    bitrate: num(b.Bitrate) ?? 0,
    codec: codecOf(b.CodecType),
  }));
  // playAddr has no watermark. downloadAddr does, so it is never used.
  variants.push({ urls: urls(video.playAddr), width, height, bitrate: num(video.bitrate) ?? 0, codec: codecOf(video.codecType) });

  const images: ImageAsset[] = list(o.imagePost?.images)
    .map((i: Raw) => ({ urls: urls(list(i.imageURL?.urlList)), liveUrls: urls(list(i.livePhoto?.urlList), list(i.video?.PlayAddr?.UrlList)) }))
    .filter((i) => i.urls.length);
  const id = text(o.id);
  const kind = o.liveRoomInfo ? 'live' : images.length ? 'images' : 'video';

  return {
    id,
    platform: 'tiktok',
    kind,
    url: `https://www.tiktok.com/@${handle || '_'}/${kind === 'images' ? 'photo' : 'video'}/${id}`,
    author: { id: text(o.author?.id), handle, name: text(o.author?.nickname ?? o.nickname) || handle },
    caption: text(o.desc) || list(o.contents).map((c: Raw) => text(c?.desc)).join(' ').trim(),
    createdAt: num(o.createTime) ?? 0,
    duration: num(video.duration) ?? 0,
    stats: {
      views: num(stats.playCount), likes: num(stats.diggCount), comments: num(stats.commentCount),
      shares: num(stats.shareCount), saves: num(stats.collectCount),
    },
    cover: urls(video.originCover, video.cover, images[0]?.urls ?? []),
    videos: images.length ? [] : variants.filter((v) => v.urls.length),
    images,
    audio: urls(o.music?.playUrl),
    flags: {
      ad: o.isAd === true,
      shop: list(o.anchors).some((a: Raw) => a?.type === 33 || a?.type === 35),
    },
  };
}

function fromDouyin(o: Raw): VideoMeta {
  const video: Raw = isObject(o.video) ? o.video : {};
  const stats: Raw = isObject(o.statistics) ? o.statistics : {};
  const clean = (v: unknown) => urls(list(v).map((u) => text(u).replace('/playwm/', '/play/')));
  const variant = (addr: Raw | undefined, bitrate: unknown, codec: VideoVariant['codec']): VideoVariant => ({
    urls: clean(addr?.url_list),
    width: num(addr?.width) ?? num(video.width) ?? 0,
    height: num(addr?.height) ?? num(video.height) ?? 0,
    bitrate: num(bitrate) ?? 0,
    codec,
  });
  const variants = [
    ...list(video.bit_rate).map((b: Raw) => variant(b.play_addr, b.bit_rate, b.is_h265 || b.is_bytevc1 ? 'other' : 'h264')),
    variant(video.play_addr_h264, 0, 'h264'),
    variant(video.play_addr, 0, video.is_h265 ? 'other' : 'h264'),
  ].filter((v) => v.urls.length);

  // url_list is the original image. download_url_list carries the watermark.
  const images: ImageAsset[] = list(o.images)
    .map((i: Raw) => ({ urls: urls(list(i.url_list)), liveUrls: clean(i.video?.play_addr_h264?.url_list ?? i.video?.play_addr?.url_list) }))
    .filter((i) => i.urls.length);
  const id = text(o.aweme_id);
  const kind = o.aweme_type === 101 || o.cell_room ? 'live' : images.length ? 'images' : 'video';

  return {
    id,
    platform: 'douyin',
    kind,
    url: `https://www.douyin.com/${kind === 'images' ? 'note' : 'video'}/${id}`,
    author: { id: text(o.author?.sec_uid), handle: text(o.author?.unique_id || o.author?.short_id), name: text(o.author?.nickname) },
    caption: text(o.desc),
    createdAt: num(o.create_time) ?? 0,
    duration: (num(video.duration) ?? num(o.duration) ?? 0) / 1000,
    stats: {
      // The web API sends 0 instead of the real play count.
      views: num(stats.play_count) || null,
      likes: num(stats.digg_count), comments: num(stats.comment_count),
      shares: num(stats.share_count), saves: num(stats.collect_count),
    },
    cover: urls(list(video.origin_cover?.url_list), list(video.cover?.url_list), images[0]?.urls ?? []),
    videos: images.length ? [] : variants,
    images,
    audio: urls(list(o.music?.play_url?.url_list), o.music?.play_url?.uri),
    flags: {
      ad: o.is_ads === true || o.is_ads === 1 || (!!o.raw_ad_data && o.raw_ad_data !== '{}'),
      shop: o.has_ecom_goods_card === true || o.anchor_info?.type === 3 || list(o.promotions).length > 0,
    },
  };
}

const isTikTokItem = (o: Raw) =>
  /^\d{15,}$/.test(text(o.id)) && (isObject(o.video) || isObject(o.imagePost)) && (isObject(o.stats) || isObject(o.statsV2));
const isDouyinItem = (o: Raw) => /^\d{15,}$/.test(text(o.aweme_id)) && (isObject(o.video) || Array.isArray(o.images)) && 'author' in o;

/** Walks any response and returns every video in it, in the order the site listed them. */
export function extractVideos(data: unknown, platform: Platform): VideoMeta[] {
  const found = new Map<string, VideoMeta>();
  const walk = (node: unknown, depth: number) => {
    if (depth > 12 || !node || typeof node !== 'object') return;
    if (Array.isArray(node)) {
      for (const child of node) walk(child, depth + 1);
      return;
    }
    const o = node as Raw;
    if (platform === 'tiktok' ? isTikTokItem(o) : isDouyinItem(o)) {
      const video = platform === 'tiktok' ? fromTikTok(o) : fromDouyin(o);
      if (!found.has(video.id)) found.set(video.id, video);
      return;
    }
    for (const child of Object.values(o)) walk(child, depth + 1);
  };
  walk(data, 0);
  return [...found.values()];
}

/** Some endpoints return partial records, so a newer record must not erase known media or numbers. */
export function mergeVideo(old: VideoMeta | undefined, next: VideoMeta): VideoMeta {
  if (!old) return next;
  const keepList = <T>(a: T[], b: T[]) => (b.length ? b : a);
  const stats = { ...old.stats };
  for (const key of Object.keys(stats) as (keyof typeof stats)[]) stats[key] = next.stats[key] ?? old.stats[key];
  return {
    ...next,
    kind: next.kind === 'video' && old.images.length ? old.kind : next.kind,
    url: next.author.handle || next.platform === 'douyin' ? next.url : old.url,
    author: next.author.name ? next.author : old.author,
    caption: next.caption || old.caption,
    createdAt: next.createdAt || old.createdAt,
    duration: next.duration || old.duration,
    stats,
    cover: keepList(old.cover, next.cover),
    videos: keepList(old.videos, next.videos),
    images: keepList(old.images, next.images),
    audio: keepList(old.audio, next.audio),
    flags: { ad: old.flags.ad || next.flags.ad, shop: old.flags.shop || next.flags.shop },
  };
}
