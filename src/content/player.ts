import { timeFromHash } from '../shared/bookmarks';
import { clampSpeed, patchSettings } from '../shared/settings';
import { speedLabel } from '../shared/format';
import { enabled, state } from './context';
import { currentItem, goNext, idFromLocation, type FeedItem } from './site';
import { toast } from './toast';

let item: FeedItem = { video: null, container: null, id: null };
const listeners = new Set<(item: FeedItem) => void>();

export const current = () => item;
export const onItem = (listener: (item: FeedItem) => void) => void listeners.add(listener);

/** Volume picked with the wheel. Null until then, so the site's own volume is respected. */
let volume: number | null = null;
let advancedFor = '';
let pendingSeek = timeFromHash(location.hash);
const seekTarget = idFromLocation();

function applyTo(video: HTMLVideoElement) {
  const { speed } = state.settings.player;
  if (!enabled()) {
    // Hand the video back at normal speed, then leave it alone.
    if (speed !== 1 && video.playbackRate === speed) video.playbackRate = 1;
    return;
  }
  if (video.playbackRate !== speed) video.playbackRate = speed;
  if (volume !== null && video.volume !== volume) video.volume = volume;
  if (pendingSeek !== null && video.readyState >= 1 && item.id === seekTarget) {
    video.currentTime = Math.min(pendingSeek, video.duration || pendingSeek);
    pendingSeek = null;
  }
}

export function refresh() {
  const next = currentItem();
  if (next.video === item.video && next.id === item.id && next.container === item.container) return;
  item = next;
  if (item.video) {
    applyTo(item.video);
    // Allowed without a click as long as another video already floats.
    if (enabled() && document.pictureInPictureElement && document.pictureInPictureElement !== item.video) {
      item.video.requestPictureInPicture().catch(() => undefined);
    }
  }
  for (const listener of listeners) listener(item);
}

export function applySettings() {
  if (item.video) applyTo(item.video);
}

export function setSpeed(value: number, announce = true) {
  const speed = clampSpeed(value);
  state.settings = { ...state.settings, player: { ...state.settings.player, speed } };
  applySettings();
  void patchSettings('player', { speed });
  if (announce) toast(`Tốc độ ${speedLabel(speed)}`);
}

export function toggleAutoScroll() {
  const autoScroll = !state.settings.player.autoScroll;
  void patchSettings('player', { autoScroll });
  toast(autoScroll ? 'Đã bật tự chuyển video' : 'Đã tắt tự chuyển video');
}

export async function togglePip() {
  if (document.pictureInPictureElement) return void (await document.exitPictureInPicture());
  if (!item.video) return toast('Không có video nào đang mở', 'error');
  item.video.disablePictureInPicture = false;
  try {
    await item.video.requestPictureInPicture();
  } catch {
    toast('Trình duyệt chưa cho mở cửa sổ nổi. Phát video rồi thử lại.', 'error');
  }
}

function onTimeUpdate(event: Event) {
  const video = event.target as HTMLVideoElement;
  if (video !== item.video || !enabled() || !state.settings.player.autoScroll || video.paused || !(video.duration > 1)) return;
  // Feeds loop, so "ended" never fires. timeupdate runs about 4 times a second of real time.
  const margin = 0.3 * video.playbackRate;
  const key = `${item.id}|${video.currentSrc}`;
  if (video.duration - video.currentTime > margin) {
    if (video.currentTime < video.duration / 2 && advancedFor === key) advancedFor = '';
    return;
  }
  if (advancedFor === key) return;
  advancedFor = key;
  void goNext();
}

function onWheel(event: WheelEvent) {
  const { volumeWheel, wheelModifier, volumeStep } = state.settings.player;
  const video = item.video;
  if (!enabled() || !volumeWheel || !video || event.ctrlKey) return;
  if ((wheelModifier === 'alt') !== event.altKey || (wheelModifier === 'shift') !== event.shiftKey) return;
  const stack = document.elementsFromPoint(event.clientX, event.clientY);
  const depth = stack.indexOf(video);
  if (depth < 0) return;
  // A scrollable panel above the video, such as comments, keeps its normal scrolling.
  const covered = stack.slice(0, depth).some((el) => !el.contains(video) && el.scrollHeight > el.clientHeight + 4 && /auto|scroll/.test(getComputedStyle(el).overflowY));
  if (covered) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  const delta = event.deltaY || event.deltaX;
  if (!delta) return;
  const base = video.muted ? 0 : video.volume;
  volume = Math.round(Math.min(1, Math.max(0, base - Math.sign(delta) * (volumeStep / 100))) * 100) / 100;
  video.volume = volume;
  video.muted = volume === 0;
  toast(`Âm lượng ${Math.round(volume * 100)}%`);
}

export function startPlayer() {
  const reapply = (event: Event) => {
    refresh();
    if (event.target === item.video) applyTo(item.video!);
  };
  // Media events do not bubble, but the capture phase still sees them.
  for (const type of ['play', 'playing', 'loadedmetadata', 'loadeddata']) document.addEventListener(type, reapply, true);
  document.addEventListener('timeupdate', onTimeUpdate, true);
  window.addEventListener('wheel', onWheel, { capture: true, passive: false });
  setInterval(refresh, 400);
}
