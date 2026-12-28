import type { VideoMeta, VideoVariant } from './types';

const MEDIA_HOSTS = [
  'tiktok.com', 'tiktokcdn.com', 'tiktokcdn-us.com', 'tiktokcdn-eu.com', 'tiktokv.com', 'tiktokv.us', 'ttwstatic.com',
  'muscdn.com', 'ibyteimg.com', 'byteoversea.com', 'douyin.com', 'iesdouyin.com', 'douyinvod.com', 'douyinpic.com',
  'douyinstatic.com', 'douyincdn.com', 'zjcdn.com', 'amemv.com', 'snssdk.com', 'pstatp.com', 'byteimg.com', '365yg.com',
  'ixigua.com', 'bytecdn.cn', 'bytedance.com',
];

/** Media links arrive through page scripts, so only the sites' own CDNs are accepted. */
export function isMediaUrl(url: unknown): url is string {
  if (typeof url !== 'string') return false;
  try {
    const { protocol, hostname } = new URL(url);
    return protocol === 'https:' && MEDIA_HOSTS.some((h) => hostname === h || hostname.endsWith(`.${h}`));
  } catch {
    return false;
  }
}

export function bestVariant(video: VideoMeta, preferH264: boolean): VideoVariant | null {
  const pool = preferH264 && video.videos.some((v) => v.codec === 'h264') ? video.videos.filter((v) => v.codec === 'h264') : video.videos;
  return [...pool].sort((a, b) => b.width * b.height - a.width * a.height || b.bitrate - a.bitrate)[0] ?? null;
}

/** Works out the extension from the file itself: the CDNs label AAC audio as video/mp4. */
export function sniffExtension(bytes: Uint8Array, kind: 'video' | 'audio' | 'image'): string | null {
  const ascii = (from: number, to: number) => String.fromCharCode(...bytes.subarray(from, to));
  if (bytes[0] === 0xff && bytes[1] === 0xd8) return 'jpg';
  if (ascii(1, 4) === 'PNG') return 'png';
  if (ascii(0, 3) === 'GIF') return 'gif';
  if (ascii(0, 4) === 'RIFF' && ascii(8, 12) === 'WEBP') return 'webp';
  if (ascii(4, 8) === 'ftyp') {
    const brand = ascii(8, 12);
    if (brand === 'avif') return 'avif';
    if (/^(heic|heix|mif1)$/.test(brand)) return 'heic';
    return kind === 'audio' ? 'm4a' : 'mp4';
  }
  if (ascii(0, 3) === 'ID3' || (bytes[0] === 0xff && (bytes[1]! & 0xe0) === 0xe0)) return 'mp3';
  return null;
}
