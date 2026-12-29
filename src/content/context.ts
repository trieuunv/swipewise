import { mergeVideo } from '../shared/extract';
import { DEFAULTS, type Settings } from '../shared/settings';
import type { ListSource, Platform, Reply, VideoMeta, WorkerRequest } from '../shared/types';

export const platform: Platform = location.hostname.endsWith('douyin.com') ? 'douyin' : 'tiktok';

/** Live settings. Replaced as a whole whenever storage changes. */
export const state: { settings: Settings } = { settings: DEFAULTS };

/** False when the master switch in the popup is off. */
export const enabled = () => state.settings.general.enabled;

export async function askWorker<T>(message: WorkerRequest): Promise<T> {
  // After the extension is updated or reloaded, scripts left in open tabs lose their connection.
  if (!chrome.runtime?.id) throw new Error('Tiện ích vừa được cập nhật. Tải lại trang để tiếp tục.');
  const reply = (await chrome.runtime.sendMessage(message)) as Reply<T>;
  if (!reply.ok) throw new Error(reply.error);
  return reply.data;
}

const VIDEO_LIMIT = 5000;
const videos = new Map<string, VideoMeta>();
const lists = new Map<string, Set<string>>();
const listeners = new Set<() => void>();

const listKey = (path: string, source: ListSource) => `${source}:${path.replace(/\/$/, '').toLowerCase()}`;

export const store = {
  get: (id: string | null) => (id ? videos.get(id) : undefined),
  all: () => [...videos.values()],
  list(source: ListSource, path = location.pathname): VideoMeta[] {
    return [...(lists.get(listKey(path, source)) ?? [])].flatMap((id) => videos.get(id) ?? []);
  },
  add(incoming: VideoMeta[], source: ListSource, path: string) {
    if (!incoming.length) return;
    const key = listKey(path, source);
    const ids = lists.get(key) ?? new Set<string>();
    lists.set(key, ids);
    for (const video of incoming) {
      videos.set(video.id, mergeVideo(videos.get(video.id), video));
      ids.add(video.id);
    }
    while (videos.size > VIDEO_LIMIT) videos.delete(videos.keys().next().value!);
    for (const listener of listeners) listener();
  },
  onChange: (listener: () => void) => void listeners.add(listener),
};
