import type { Bookmark } from './types';

// One storage key per bookmark: the page and the side panel can write at the same time safely.
const PREFIX = 'bookmark:';

export async function listBookmarks(): Promise<Bookmark[]> {
  const all = await chrome.storage.local.get(null);
  return Object.entries(all)
    .filter(([key]) => key.startsWith(PREFIX))
    .map(([, value]) => value as Bookmark)
    .sort((a, b) => b.createdAt - a.createdAt);
}

export const saveBookmark = (bookmark: Bookmark) => chrome.storage.local.set({ [PREFIX + bookmark.id]: bookmark });
export const deleteBookmark = (id: string) => chrome.storage.local.remove(PREFIX + id);

export function onBookmarks(listener: () => void): () => void {
  const handler = (changes: Record<string, unknown>, area: string) => {
    if (area === 'local' && Object.keys(changes).some((key) => key.startsWith(PREFIX))) listener();
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}

export function parseTags(input: string): string[] {
  return [...new Set(input.split(',').map((tag) => tag.trim().replace(/^#/, '').toLowerCase()).filter(Boolean))];
}

export const TIME_HASH = 'tu-t';
export const bookmarkLink = (b: Bookmark) => (b.time > 0 ? `${b.url}#${TIME_HASH}=${b.time.toFixed(1)}` : b.url);

export function timeFromHash(hash: string): number | null {
  const match = new RegExp(`${TIME_HASH}=([\\d.]+)`).exec(hash);
  const time = match ? Number(match[1]) : NaN;
  return Number.isFinite(time) ? time : null;
}

/** Validates an imported file. Entries that are not usable bookmarks are dropped. */
export function parseBookmarkFile(text: string): Bookmark[] {
  const data: unknown = JSON.parse(text);
  if (!Array.isArray(data)) return [];
  return data.flatMap((raw: Partial<Bookmark> | null): Bookmark[] => {
    if (!raw || typeof raw.id !== 'string' || typeof raw.url !== 'string') return [];
    if (!/^https:\/\/www\.(tiktok|douyin)\.com\//.test(raw.url)) return [];
    return [{
      id: raw.id,
      platform: raw.url.includes('douyin.com') ? 'douyin' : 'tiktok',
      videoId: String(raw.videoId ?? ''),
      url: raw.url,
      author: String(raw.author ?? ''),
      caption: String(raw.caption ?? ''),
      thumb: typeof raw.thumb === 'string' && raw.thumb.startsWith('data:image/') ? raw.thumb : '',
      time: Number(raw.time) || 0,
      note: String(raw.note ?? ''),
      tags: Array.isArray(raw.tags) ? raw.tags.map(String) : [],
      createdAt: Number(raw.createdAt) || Date.now(),
    }];
  });
}
