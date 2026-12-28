import type { SortState, VideoMeta } from './types';
import { isoDate } from './format';

export type Metric = 'views' | 'likes';

/** Douyin hides play counts on the web, so channels without them are measured by likes. */
export function pickMetric(videos: VideoMeta[]): Metric {
  const withViews = videos.filter((v) => v.stats.views !== null).length;
  return withViews * 2 >= videos.length ? 'views' : 'likes';
}

export interface ChannelStats {
  metric: Metric;
  count: number;
  average: number;
  median: number;
  total: number;
  /** Video id -> how many times the channel average it reached. Only videos at or above the multiplier. */
  outliers: Map<string, number>;
}

export function analyse(videos: VideoMeta[], multiplier: number): ChannelStats {
  const metric = pickMetric(videos);
  const scored = videos.flatMap((v) => {
    const value = v.stats[metric];
    return value === null ? [] : [{ id: v.id, value }];
  });
  const sorted = scored.map((s) => s.value).sort((a, b) => a - b);
  const total = sorted.reduce((sum, value) => sum + value, 0);
  const average = sorted.length ? total / sorted.length : 0;
  const mid = sorted.length >> 1;
  const median = !sorted.length ? 0 : sorted.length % 2 ? sorted[mid]! : (sorted[mid - 1]! + sorted[mid]!) / 2;
  const outliers = new Map<string, number>();
  // An average of one or two videos says nothing about the channel.
  if (average > 0 && sorted.length >= 3) {
    for (const { id, value } of scored) if (value >= average * multiplier) outliers.set(id, value / average);
  }
  return { metric, count: scored.length, average, median, total, outliers };
}

export function sortVideos(videos: VideoMeta[], { key, dir }: SortState): VideoMeta[] {
  const value = (v: VideoMeta) => (key === 'date' ? v.createdAt : v.stats[key]);
  const sign = dir === 'desc' ? -1 : 1;
  return [...videos].sort((a, b) => {
    const [x, y] = [value(a), value(b)];
    if (x === null || y === null) return x === y ? 0 : x === null ? 1 : -1;
    return (x - y) * sign;
  });
}

const HEADERS = ['id', 'platform', 'type', 'url', 'author', 'caption', 'views', 'likes', 'comments', 'shares', 'saves', 'date', 'duration_seconds'];

const toRow = (v: VideoMeta) => [
  v.id, v.platform, v.kind, v.url, v.author.handle || v.author.name, v.caption,
  v.stats.views, v.stats.likes, v.stats.comments, v.stats.shares, v.stats.saves, isoDate(v.createdAt), Math.round(v.duration),
];

function csvCell(value: string | number | null): string {
  if (value === null) return '';
  let text = String(value);
  // Captions come from strangers: a leading = + - @ would run as a formula in Excel.
  if (typeof value === 'string' && /^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

/** The byte order mark makes Excel read the file as UTF-8. */
export function toCsv(videos: VideoMeta[]): string {
  const rows = videos.map((v) => toRow(v).map(csvCell).join(','));
  return `\ufeff${[HEADERS.join(','), ...rows].join('\r\n')}\r\n`;
}

export function toJson(videos: VideoMeta[]): string {
  return JSON.stringify(videos.map((v) => Object.fromEntries(toRow(v).map((cell, i) => [HEADERS[i], cell]))), null, 2);
}
