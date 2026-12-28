import type { Settings } from './settings';
import type { VideoMeta } from './types';

const normalise = (text: string) => text.normalize('NFC').toLowerCase();

export function matchKeyword(text: string, keywords: string[]): string | null {
  if (!text || !keywords.length) return null;
  const haystack = normalise(text);
  return keywords.find((k) => k.trim() && haystack.includes(normalise(k.trim()))) ?? null;
}

export function parseKeywords(input: string): string[] {
  return [...new Set(input.split(/[\n,]/).map((k) => k.trim()).filter(Boolean))];
}

/** Why a feed item should be skipped, worded for the toast, or null to keep it. */
export function skipReason(video: VideoMeta, filter: Settings['filter']): string | null {
  if (filter.live && video.kind === 'live') return 'livestream';
  if (filter.ads && video.flags.ad) return 'quảng cáo';
  if (filter.shop && video.flags.shop) return 'video gắn giỏ hàng';
  const keyword = matchKeyword(`${video.caption} ${video.author.name} ${video.author.handle}`, filter.keywords);
  return keyword ? `từ khóa “${keyword}”` : null;
}
