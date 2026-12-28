export type Platform = 'tiktok' | 'douyin';
export type VideoKind = 'video' | 'images' | 'live';
export type ListSource = 'post' | 'liked' | 'other';

export interface VideoStats {
  /** null when the site does not expose the number (Douyin web always reports 0 plays). */
  views: number | null;
  likes: number | null;
  comments: number | null;
  shares: number | null;
  saves: number | null;
}

export interface VideoVariant {
  urls: string[];
  width: number;
  height: number;
  bitrate: number;
  codec: 'h264' | 'other';
}

export interface ImageAsset {
  urls: string[];
  /** Motion part of a Live Photo. */
  liveUrls: string[];
}

export interface VideoMeta {
  id: string;
  platform: Platform;
  kind: VideoKind;
  url: string;
  author: { id: string; handle: string; name: string };
  caption: string;
  /** Unix seconds. */
  createdAt: number;
  /** Seconds. */
  duration: number;
  stats: VideoStats;
  cover: string[];
  videos: VideoVariant[];
  images: ImageAsset[];
  audio: string[];
  flags: { ad: boolean; shop: boolean };
}

export interface Bookmark {
  id: string;
  platform: Platform;
  videoId: string;
  url: string;
  author: string;
  caption: string;
  /** Small data URL, because the site's cover links expire. */
  thumb: string;
  /** Position in the video, in seconds. */
  time: number;
  note: string;
  tags: string[];
  createdAt: number;
}

export type SortKey = 'views' | 'likes' | 'comments' | 'date';
export interface SortState {
  key: SortKey;
  dir: 'desc' | 'asc';
}

export interface PageState {
  platform: Platform;
  isProfile: boolean;
  profileName: string;
  channel: VideoMeta[];
  liked: VideoMeta[];
  all: VideoMeta[];
  sort: SortState | null;
  collecting: boolean;
}

/** Messages sent from extension pages to the content script. */
export type PageRequest =
  | { type: 'page:get' }
  | { type: 'page:sort'; sort: SortState | null }
  | { type: 'page:collect'; run: boolean };

/** Messages sent to the service worker. */
export type WorkerRequest =
  | { type: 'translate'; texts: string[]; from: string; to: string }
  | { type: 'download'; url: string; filename: string }
  | { type: 'panel:open' };

export type Reply<T> = { ok: true; data: T } | { ok: false; error: string };
