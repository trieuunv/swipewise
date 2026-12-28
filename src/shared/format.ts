import type { VideoMeta } from './types';

export function compactNumber(value: number | null): string {
  if (value === null) return '–';
  const units: [number, string][] = [[1e9, 'B'], [1e6, 'M'], [1e3, 'K']];
  for (const [size, unit] of units) {
    if (value >= size) return `${(value / size).toFixed(value / size >= 100 ? 0 : 1).replace(/\.0$/, '')}${unit}`;
  }
  return String(Math.round(value));
}

export function clock(seconds: number): string {
  const total = Math.max(0, Math.floor(seconds));
  const [h, m, s] = [Math.floor(total / 3600), Math.floor((total % 3600) / 60), total % 60];
  return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
}

export function isoDate(unixSeconds: number): string {
  if (!unixSeconds) return '';
  const d = new Date(unixSeconds * 1000);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

export const speedLabel = (speed: number) => `${Number(speed.toFixed(2))}×`;

/** Removes characters that Windows or macOS refuse in file names. */
export function safeFilename(name: string): string {
  const cleaned = name
    .replace(/[\\/:*?"<>|\u0000-\u001f~]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  return [...cleaned].slice(0, 120).join('').replace(/^[. ]+|[. ]+$/g, '') || 'video';
}

export function buildFilename(template: string, video: VideoMeta): string {
  const values: Record<string, string> = {
    author: video.author.handle || video.author.name,
    id: video.id,
    date: isoDate(video.createdAt),
    caption: [...video.caption].slice(0, 60).join(''),
  };
  return safeFilename(template.replace(/\{(\w+)\}/g, (_, key: string) => values[key] ?? ''));
}
