import { zipSync } from 'fflate';
import { buildFilename } from '../shared/format';
import { bestVariant, sniffExtension } from '../shared/media';
import type { VideoMeta } from '../shared/types';
import { askWorker, state, store } from './context';
import { current } from './player';
import { errorText, toast } from './toast';

export type DownloadKind = 'media' | 'audio' | 'cover';
type FileKind = 'video' | 'audio' | 'image';

interface Fetched {
  bytes: Uint8Array<ArrayBuffer>;
  ext: string;
}

async function read(url: string, credentials: RequestCredentials, kind: FileKind, onProgress?: (ratio: number) => void): Promise<Fetched> {
  const response = await fetch(url, { credentials });
  if (!response.ok || !response.body) throw new Error(`HTTP ${response.status}`);
  const total = Number(response.headers.get('content-length')) || 0;
  const chunks: Uint8Array[] = [];
  let size = 0;
  const reader = response.body.getReader();
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    chunks.push(value);
    size += value.length;
    if (total) onProgress?.(size / total);
  }
  const bytes = new Uint8Array(size);
  let offset = 0;
  for (const chunk of chunks) {
    bytes.set(chunk, offset);
    offset += chunk.length;
  }
  // An expired link can answer 200 with an HTML page.
  const ext = sniffExtension(bytes, kind);
  if (!ext) throw new Error('Tệp trả về không phải media.');
  return { bytes, ext };
}

/**
 * Fetches from inside the page, as the site's own player does, so the CDN sees the right origin.
 * Links on the site's domain need its cookies. The other CDNs refuse requests that carry them.
 */
async function fetchFirst(urls: string[], kind: FileKind, onProgress?: (ratio: number) => void): Promise<Fetched> {
  let last: unknown = new Error('Không có liên kết tải.');
  for (const url of urls) {
    const sameSite = /(^|\.)(tiktok|douyin)\.com$/.test(new URL(url).hostname);
    for (const credentials of sameSite ? (['include', 'omit'] as const) : (['omit', 'include'] as const)) {
      try {
        return await read(url, credentials, kind, onProgress);
      } catch (error) {
        last = error;
      }
    }
  }
  throw last;
}

function save(bytes: Uint8Array<ArrayBuffer>, filename: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([bytes]));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 60_000);
}

async function saveOne(urls: string[], kind: FileKind, base: string, fallbackExt: string, onProgress: (ratio: number) => void) {
  try {
    const { bytes, ext } = await fetchFirst(urls, kind, onProgress);
    save(bytes, `${base}.${ext}`);
  } catch (error) {
    if (!urls[0]) throw error;
    // The page may block the request. The browser's download manager is not bound by that.
    await askWorker({ type: 'download', url: urls[0], filename: `${base}.${fallbackExt}` });
  }
}

async function saveImages(video: VideoMeta, base: string, onProgress: (ratio: number) => void) {
  const jobs = video.images.flatMap((image, i) => {
    const name = String(i + 1).padStart(2, '0');
    const jobs: { urls: string[]; kind: FileKind; name: string }[] = [{ urls: image.urls, kind: 'image', name }];
    if (image.liveUrls.length) jobs.push({ urls: image.liveUrls, kind: 'video', name: `${name}_live` });
    return jobs;
  });
  const files: Record<string, Uint8Array<ArrayBuffer>> = {};
  let done = 0;
  for (const job of jobs) {
    const { bytes, ext } = await fetchFirst(job.urls, job.kind);
    files[`${job.name}.${ext}`] = bytes;
    onProgress(++done / jobs.length);
  }
  const entries = Object.entries(files);
  if (entries.length === 1 || !state.settings.download.zip) {
    for (const [name, bytes] of entries) save(bytes, `${base}_${name}`);
  } else {
    save(new Uint8Array(zipSync(files, { level: 0 })), `${base}.zip`);
  }
}

let busy = false;
let report: (ratio: number | null) => void = () => undefined;
export const onDownloadProgress = (listener: typeof report) => void (report = listener);

export async function download(kind: DownloadKind) {
  if (busy) return toast('Đang tải tệp trước, chờ một chút');
  const video = store.get(current().id);
  if (!video) return toast('Chưa có dữ liệu của video này. Tải lại trang rồi thử lại.', 'error');
  const base = buildFilename(state.settings.download.filename, video);
  busy = true;
  report(0);
  try {
    if (kind === 'audio') {
      if (!video.audio.length) throw new Error('Video này không có tệp âm thanh riêng.');
      await saveOne(video.audio, 'audio', `${base}_audio`, 'mp3', report);
    } else if (kind === 'cover') {
      if (!video.cover.length) throw new Error('Không tìm thấy ảnh bìa.');
      await saveOne(video.cover, 'image', `${base}_cover`, 'jpg', report);
    } else if (video.images.length) {
      await saveImages(video, base, report);
    } else {
      const variant = bestVariant(video, state.settings.download.preferH264);
      if (!variant) throw new Error('Chưa có liên kết tải. Mở video trong trang riêng rồi thử lại.');
      await saveOne(variant.urls, 'video', base, 'mp4', report);
    }
    toast('Đã tải xong');
  } catch (error) {
    toast(`Không tải được: ${errorText(error)}`, 'error');
  } finally {
    busy = false;
    report(null);
  }
}

/** Shrinks the cover to a small data URL that outlives the site's signed link. */
export async function makeThumb(video: VideoMeta | undefined): Promise<string> {
  try {
    const { bytes } = await fetchFirst(video?.cover.slice(0, 2) ?? [], 'image');
    const bitmap = await createImageBitmap(new Blob([bytes]));
    const width = 120;
    const height = Math.round((bitmap.height / bitmap.width) * width);
    const canvas = document.createElement('canvas');
    Object.assign(canvas, { width, height });
    canvas.getContext('2d')!.drawImage(bitmap, 0, 0, width, height);
    return canvas.toDataURL('image/webp', 0.75);
  } catch {
    return '';
  }
}
