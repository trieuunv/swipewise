import bookmarkIcon from 'lucide-static/icons/bookmark.svg?raw';
import cleanIcon from 'lucide-static/icons/eye-off.svg?raw';
import downloadIcon from 'lucide-static/icons/download.svg?raw';
import gripIcon from 'lucide-static/icons/grip-vertical.svg?raw';
import languagesIcon from 'lucide-static/icons/languages.svg?raw';
import nextIcon from 'lucide-static/icons/list-video.svg?raw';
import panelIcon from 'lucide-static/icons/panel-right-open.svg?raw';
import pipIcon from 'lucide-static/icons/picture-in-picture-2.svg?raw';
import { listBookmarks, parseTags, saveBookmark } from '../shared/bookmarks';
import { clock, speedLabel } from '../shared/format';
import { ACTION_LABELS, formatCombo, type Action } from '../shared/hotkeys';
import { bestVariant } from '../shared/media';
import { HOTKEY_SPEED_STEP, SPEED_MAX, SPEED_MIN, SPEED_STEP } from '../shared/settings';
import { isClean, onClean, toggleClean } from './clean';
import { askWorker, enabled, platform, state, store } from './context';
import css from './dock.css?inline';
import { download, makeThumb, onDownloadProgress } from './download';
import { current, onItem, setSpeed, toggleAutoScroll, togglePip } from './player';
import { errorText, setToastRenderer, toast } from './toast';
import type { NowState } from '../shared/types';
import { toggleAutoTranslate } from './translate';

type Child = Node | string;
type Tags = Pick<HTMLElementTagNameMap, 'div' | 'span' | 'button' | 'input' | 'textarea' | 'label' | 'h2' | 'p' | 'i' | 'b' | 'style'>;
function h<K extends keyof Tags>(tag: K, props: Partial<Tags[K]> = {}, ...children: Child[]): Tags[K] {
  const el: Tags[K] = document.createElement(tag);
  Object.assign(el, props);
  el.append(...children);
  return el;
}

const host = document.createElement('swipewise-dock');
const root = h('div', { className: 'root' });
const pop = h('div', { className: 'pop', hidden: true });
const toastBox = h('div', { className: 'toast', hidden: true, role: 'status' });
const bar = h('div', { className: 'bar', role: 'toolbar', ariaLabel: 'Swipewise' });
const speedButton = h('button', { className: 'speed', type: 'button' });
let openPop = '';

function iconButton(action: Action | null, svg: string, label: string, onClick: () => void) {
  const button = h('button', { className: 'icon', type: 'button', ariaLabel: label, onclick: onClick });
  // Static markup bundled with the extension.
  button.innerHTML = svg;
  button.dataset.action = action ?? 'panel';
  return button;
}

export const actions: Record<Action, () => void> = {
  speedUp: () => setSpeed(state.settings.player.speed + HOTKEY_SPEED_STEP),
  speedDown: () => setSpeed(state.settings.player.speed - HOTKEY_SPEED_STEP),
  speedReset: () => setSpeed(1),
  autoScroll: toggleAutoScroll,
  pip: () => void togglePip(),
  clean: toggleClean,
  translate: toggleAutoTranslate,
  bookmark: () => togglePop('bookmark', bookmarkForm),
  download: () => void download('media'),
};

const buttons = {
  autoScroll: iconButton('autoScroll', nextIcon, ACTION_LABELS.autoScroll, actions.autoScroll),
  pip: iconButton('pip', pipIcon, ACTION_LABELS.pip, actions.pip),
  clean: iconButton('clean', cleanIcon, ACTION_LABELS.clean, actions.clean),
  translate: iconButton('translate', languagesIcon, ACTION_LABELS.translate, actions.translate),
  bookmark: iconButton('bookmark', bookmarkIcon, ACTION_LABELS.bookmark, actions.bookmark),
  download: iconButton('download', downloadIcon, 'Tải xuống', () => togglePop('download', downloadMenu)),
};

function closePop() {
  openPop = '';
  pop.hidden = true;
  pop.replaceChildren();
}

function togglePop(name: string, build: () => Child[]) {
  if (openPop === name) return closePop();
  if (name === 'bookmark' && !current().id) return toast('Không có video nào đang mở', 'error');
  openPop = name;
  pop.className = name === 'download' ? 'pop menu' : 'pop';
  pop.replaceChildren(...build());
  pop.hidden = false;
  pop.querySelector<HTMLElement>('input:not([type=checkbox]), button:not(:disabled)')?.focus();
}

function speedRuler(): Child[] {
  const ticks = h('div', { className: 'ticks' });
  for (let step = 0; step <= 25; step++) {
    const speed = SPEED_MIN + step / 10;
    const left = `${((speed - SPEED_MIN) / (SPEED_MAX - SPEED_MIN)) * 100}%`;
    const tick = h('i', { className: step % 5 === 0 ? 'major' : '' });
    tick.style.left = left;
    ticks.append(tick);
    if (step % 5 === 0) {
      const label = h('b', {}, speedLabel(speed));
      label.style.left = left;
      ticks.append(label);
    }
  }
  const input = h('input', {
    type: 'range', min: String(SPEED_MIN), max: String(SPEED_MAX), step: String(SPEED_STEP),
    value: String(state.settings.player.speed), ariaLabel: 'Tốc độ phát',
    oninput: () => setSpeed(Number(input.value), false),
  });
  return [h('h2', {}, 'Tốc độ phát'), h('div', { className: 'ruler' }, ticks, input)];
}

/** The video in view, as the popup shows it. */
export function nowState(): NowState {
  const { id, video: element } = current();
  const video = store.get(id);
  const variant = video && bestVariant(video, state.settings.download.preferH264);
  const live = video?.images.some((i) => i.liveUrls.length);
  const media = video?.images.length
    ? { label: live ? 'Ảnh và Live Photo' : 'Tất cả ảnh', detail: `${video.images.length} ảnh` }
    : variant ? { label: 'Video không watermark', detail: variant.width ? `${variant.width}×${variant.height}` : '' } : null;
  const time = element && Number.isFinite(element.currentTime) ? element.currentTime : 0;
  return { id, video: !!element, clean: isClean(), media, audio: !!video?.audio.length, cover: !!video?.cover.length, time };
}

function downloadMenu(): Child[] {
  const now = nowState();
  const row = (label: string, detail: string, ok: boolean, kind: Parameters<typeof download>[0]) =>
    h('button', { className: 'item', type: 'button', disabled: !ok, onclick: () => { closePop(); void download(kind); } }, label, h('span', {}, detail));
  return [
    row(now.media?.label ?? 'Video không watermark', now.media?.detail ?? '', !!now.media, 'media'),
    row('Âm thanh', '', now.audio, 'audio'),
    row('Ảnh bìa gốc', '', now.cover, 'cover'),
    ...(store.get(now.id) ? [] : [h('p', { className: 'item' }, 'Chưa có dữ liệu của video này. Tải lại trang rồi thử lại.')]),
  ];
}

/** Saves the video in view. Used by the toolbar form and by the popup. */
export async function saveCurrent({ keepTime, tags, note }: { keepTime: boolean; tags: string; note: string }) {
  const { id, video } = current();
  if (!id) return toast('Không có video nào đang mở', 'error');
  const meta = store.get(id);
  const time = video && Number.isFinite(video.currentTime) ? video.currentTime : 0;
  try {
    const handle = meta?.author.handle || meta?.author.name || '';
    await saveBookmark({
      id: crypto.randomUUID(), platform, videoId: id,
      url: meta?.url ?? `${location.origin}${location.pathname}`,
      author: handle, caption: meta?.caption ?? document.title, thumb: await makeThumb(meta),
      time: keepTime ? time : 0, note: note.trim(), tags: parseTags(tags), createdAt: Date.now(),
    });
    closePop();
    toast('Đã lưu vào thư viện');
  } catch (error) {
    toast(`Không lưu được: ${errorText(error)}`, 'error');
  }
}

function bookmarkForm(): Child[] {
  const { video } = current();
  const time = video && Number.isFinite(video.currentTime) ? video.currentTime : 0;
  const keepTime = h('input', { type: 'checkbox', checked: time > 1 });
  const tags = h('input', { type: 'text', placeholder: 'nấu ăn, công thức' });
  const note = h('textarea', { placeholder: 'Ghi lại điều cần nhớ' });
  const submit = () => saveCurrent({ keepTime: keepTime.checked, tags: tags.value, note: note.value });
  submitForm = () => void submit();
  return [
    h('h2', {}, 'Lưu vào thư viện'),
    ...(video ? [h('label', { className: 'check' }, keepTime, `Lưu mốc ${clock(time)}`)] : []),
    h('label', {}, 'Nhãn, cách nhau bằng dấu phẩy', tags),
    h('label', {}, 'Ghi chú', note),
    h('div', { className: 'row' },
      h('button', { type: 'button', onclick: closePop }, 'Hủy'),
      h('button', { type: 'button', className: 'primary', onclick: () => void submit() }, 'Lưu')),
  ];
}
let submitForm: () => void = () => undefined;

/**
 * Keys typed inside the dock never reach the site, which would treat them as its own shortcuts.
 * Returns true when the event belonged to the dock.
 */
export function handleDockKey(event: KeyboardEvent): boolean {
  if (!event.composedPath().includes(host)) return false;
  event.stopImmediatePropagation();
  if (event.type !== 'keydown') return true;
  if (event.key === 'Escape') closePop();
  const field = event.composedPath()[0];
  if (openPop === 'bookmark' && event.key === 'Enter' && !event.isComposing && (field instanceof HTMLInputElement || event.ctrlKey)) {
    event.preventDefault();
    submitForm();
  }
  return true;
}

export function renderDock() {
  const { player, hotkeys, translate } = state.settings;
  speedButton.textContent = speedLabel(player.speed);
  speedButton.title = `Tốc độ (${formatCombo(hotkeys.speedDown)} và ${formatCombo(hotkeys.speedUp)})`;
  for (const [action, button] of Object.entries(buttons) as [keyof typeof buttons, HTMLButtonElement][]) {
    button.title = `${button.ariaLabel} (${formatCombo(hotkeys[action])})`;
  }
  buttons.autoScroll.ariaPressed = String(player.autoScroll);
  buttons.translate.ariaPressed = String(translate.auto);
  const item = current();
  bar.hidden = !enabled() || !player.showDock || !(item.video || item.id);
  if (bar.hidden && openPop) closePop();
}

function place(left: number, bottom: number) {
  root.style.left = `${Math.min(Math.max(8, left), Math.max(8, innerWidth - 380))}px`;
  root.style.bottom = `${Math.min(Math.max(8, bottom), Math.max(8, innerHeight - 60))}px`;
}

function makeDraggable(grip: HTMLElement) {
  grip.addEventListener('pointerdown', (start) => {
    const box = root.getBoundingClientRect();
    const [left, bottom] = [box.left, innerHeight - box.bottom];
    grip.setPointerCapture(start.pointerId);
    const move = (e: PointerEvent) => place(left + e.clientX - start.clientX, bottom - (e.clientY - start.clientY));
    grip.addEventListener('pointermove', move);
    grip.addEventListener('lostpointercapture', () => {
      grip.removeEventListener('pointermove', move);
      void chrome.storage.local.set({ dock: { left: parseFloat(root.style.left), bottom: parseFloat(root.style.bottom) } });
    }, { once: true });
  });
}

/** The page's CSP can block font links, so the files are read by the extension and registered directly. */
async function loadFonts() {
  // Ranges copied from @fontsource-variable/inter/index.css, matching the files in public/fonts.
  const subsets: [string, string][] = [
    ['latin', 'U+0, U+20-7E, U+A0-AC, U+AE-FF, U+131, U+152-153, U+1D5-1D8, U+1DB-1DC, U+1DE-1DF, U+1FA-1FB, U+22A-22D, U+2BB-2BC, U+2C6, U+2DA, U+2DC, U+300-304, U+308-30A, U+323, U+327, U+1E08-1E09, U+1E2E-1E2F, U+1E4C-1E4F, U+1EA0-1EA1, U+1EA4-1EAD, U+1EB8-1EB9, U+1EBE-1EC7, U+1ECC-1ECD, U+1ED0-1ED9, U+2002, U+2009, U+200B, U+2013-2014, U+2018-201A, U+201C-201E, U+2022, U+2026, U+2032-2033, U+2039-203A, U+2044, U+20AC, U+2122, U+2191, U+2193, U+2212, U+FEFF'],
    ['latin-ext', 'U+0, U+20, U+A0, U+100-130, U+132-148, U+14A-151, U+154-1C3, U+1C5-254, U+256-27B, U+27E-284, U+286-290, U+292-2A4, U+2A6-2BA, U+2BC-2C5, U+2C7-2CC, U+2CE-2D7, U+2DD-301, U+303-304, U+308-309, U+323, U+1D00, U+1D0D, U+1D1B, U+1D43, U+1D47-1D49, U+1D4D, U+1D4F-1D50, U+1D52, U+1D56-1D58, U+1D5B, U+1D62-1D65, U+1D9C, U+1DA0, U+1DBB, U+1DBF, U+1E00-1E9B, U+1E9D-1E9F, U+1EF2-1EFF, U+2020, U+20A0-20AB, U+20AD-20AF, U+20B1-20B5, U+20B8-20BA, U+20BC-20BF, U+2113, U+2C7C, U+2C7F, U+A7FF'],
    ['vietnamese', 'U+0, U+20, U+A0, U+102-103, U+110-111, U+128-129, U+168-169, U+1A0-1A1, U+1AF-1B0, U+300-301, U+303-304, U+306, U+308-309, U+31B, U+323, U+1EA0-1EF9, U+20AB'],
  ];
  await Promise.all(subsets.map(async ([name, unicodeRange]) => {
    const file = await fetch(chrome.runtime.getURL(`fonts/inter-${name}-wght-normal.woff2`));
    const face = new FontFace('TU Inter', await file.arrayBuffer(), { weight: '100 900', unicodeRange });
    document.fonts.add(await face.load());
  }));
}

export async function startDock() {
  const shadow = host.attachShadow({ mode: 'open' });
  const grip = h('span', { className: 'grip', title: 'Kéo để di chuyển' });
  grip.innerHTML = gripIcon;
  speedButton.onclick = () => togglePop('speed', speedRuler);
  const progress = h('span', { className: 'progress', hidden: true });
  bar.append(
    grip, speedButton, h('span', { className: 'sep' }), buttons.autoScroll, buttons.pip, buttons.clean, buttons.translate,
    h('span', { className: 'sep' }), buttons.bookmark, buttons.download, progress,
    iconButton(null, panelIcon, 'Mở thư viện và phân tích', () => void askWorker({ type: 'panel:open' }).catch((e) => toast(errorText(e), 'error'))),
  );
  root.append(toastBox, pop, bar);
  shadow.append(h('style', { textContent: css }), root);
  // Keep keyboard focus on the page after a click, so the site's own shortcuts go on working.
  bar.addEventListener('mousedown', (e) => e.preventDefault());
  makeDraggable(grip);

  let timer: ReturnType<typeof setTimeout>;
  setToastRenderer((text, tone) => {
    toastBox.textContent = text;
    toastBox.className = `toast ${tone}`;
    toastBox.hidden = false;
    clearTimeout(timer);
    timer = setTimeout(() => (toastBox.hidden = true), tone === 'error' ? 5000 : 1800);
  });
  onDownloadProgress((ratio) => {
    progress.hidden = ratio === null;
    buttons.download.hidden = ratio !== null;
    progress.textContent = `${Math.round((ratio ?? 0) * 100)}%`;
  });
  onClean((on) => {
    root.classList.toggle('clean', on);
    buttons.clean.ariaPressed = String(on);
  });

  const markSaved = async () => {
    const { id } = current();
    const saved = !!id && (await listBookmarks()).some((b) => b.videoId === id);
    buttons.bookmark.ariaPressed = String(saved);
  };
  onItem(() => {
    if (openPop !== 'speed') closePop();
    renderDock();
    void markSaved();
  });
  chrome.storage.onChanged.addListener(() => void markSaved());

  // Only the full-screen element and its children are drawn, so the dock moves into it.
  const mount = () => (document.fullscreenElement ?? document.documentElement).append(host);
  document.addEventListener('fullscreenchange', mount);
  mount();
  const { dock } = await chrome.storage.local.get('dock') as { dock?: { left: number; bottom: number } };
  if (dock) place(dock.left, dock.bottom);
  renderDock();
  void loadFonts().catch(() => undefined);
}
