import { current, onItem } from './player';
import { toast } from './toast';
import { state } from './context';
import { formatCombo } from '../shared/hotkeys';

const ATTR = 'data-tu-clean';
let on = false;
let timer: ReturnType<typeof setInterval> | undefined;
const listeners = new Set<(on: boolean) => void>();
export const onClean = (listener: (on: boolean) => void) => void listeners.add(listener);
export const isClean = () => on;

const restore = () => document.querySelectorAll(`[${ATTR}]`).forEach((el) => el.removeAttribute(ATTR));

/** TikTok can draw the picture on a canvas next to the <video>. Hiding that would leave a black screen. */
const isPicture = (el: Element) => el.matches('video, canvas') || !!el.querySelector('video, canvas');

/**
 * Hides everything around the video by walking up from it and hiding each level's siblings.
 * This needs no class names, so it keeps working when the sites rename theirs.
 */
function hideOverlays() {
  const { video, container } = current();
  if (!video) return;
  const frame = (container ?? video).getBoundingClientRect();
  let insideItem = !!container;
  for (let node: Element = video; node.parentElement && node !== document.body; node = node.parentElement) {
    if (node === container) insideItem = false;
    for (const sibling of node.parentElement.children) {
      if (sibling === node || sibling.hasAttribute(ATTR) || isPicture(sibling)) continue;
      const r = sibling.getBoundingClientRect();
      const overlaps = r.right > frame.left && r.left < frame.right && r.bottom > frame.top && r.top < frame.bottom;
      // Some layouts place the caption and buttons outside the feed item, on top of it.
      if (insideItem || (overlaps && r.width * r.height > 0)) sibling.setAttribute(ATTR, '');
    }
  }
}

export function toggleClean() {
  if (!on && !current().video) return toast('Không có video nào đang mở', 'error');
  on = !on;
  clearInterval(timer);
  restore();
  if (on) {
    hideOverlays();
    timer = setInterval(hideOverlays, 800);
  }
  for (const listener of listeners) listener(on);
  toast(on ? `Đã ẩn lớp phủ. Nhấn ${formatCombo(state.settings.hotkeys.clean)} để hiện lại.` : 'Đã hiện lại lớp phủ');
}

/** Shows the overlays again without a message, when the extension is switched off. */
export function stopClean() {
  if (!on) return;
  on = false;
  clearInterval(timer);
  restore();
  for (const listener of listeners) listener(on);
}

export function startClean() {
  onItem(() => {
    if (!on) return;
    restore();
    hideOverlays();
  });
}
