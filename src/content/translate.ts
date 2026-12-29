import { hasForeignScript, shouldTranslateQuery } from '../shared/translate';
import { patchSettings } from '../shared/settings';
import { askWorker, enabled, platform, state } from './context';
import { site } from './site';
import { errorText, toast } from './toast';

interface Entry {
  source: string;
  box: HTMLElement;
  status: 'idle' | 'busy' | 'done' | 'failed';
  result: string;
}
const entries = new Map<HTMLElement, Entry>();

/** The element holding only the comment's words, without the name, date and buttons. */
function commentBody(comment: HTMLElement): HTMLElement | null {
  if (platform === 'tiktok') return comment;
  return comment.querySelector('.comment-item-info-wrap')?.nextElementSibling as HTMLElement | null;
}

/**
 * Where to put the translation. Captions often sit in a box that cuts text after two lines,
 * or in a flex row, and the translation would be clipped or pushed aside there.
 */
function anchorOf(el: HTMLElement): HTMLElement {
  let anchor = el;
  let node = el.parentElement;
  for (let depth = 0; node && depth < 3; depth++, node = node.parentElement) {
    const style = getComputedStyle(node);
    const isRow = style.display.includes('flex') && style.flexDirection.startsWith('row');
    if (style.overflowY === 'hidden' || style.webkitLineClamp !== 'none' || (isRow && anchor !== el)) anchor = node;
  }
  return anchor;
}

const textOf = (el: HTMLElement) => el.innerText.trim();

function render(entry: Entry) {
  const { box, status, result } = entry;
  box.replaceChildren();
  if (status === 'done') {
    const text = document.createElement('span');
    text.className = 'tu-tr-text';
    text.textContent = result;
    box.append(text);
  }
  const button = document.createElement('button');
  button.type = 'button';
  button.textContent = { idle: 'Dịch', busy: 'Đang dịch…', done: 'Ẩn bản dịch', failed: 'Dịch lại' }[status];
  button.disabled = status === 'busy';
  button.addEventListener('click', (event) => {
    event.preventDefault();
    event.stopPropagation();
    if (entry.status === 'done') {
      entry.status = 'idle';
      render(entry);
    } else {
      void run([entry]);
    }
  });
  box.append(button);
}

async function run(batch: Entry[]) {
  if (!batch.length) return;
  for (const entry of batch) {
    entry.status = 'busy';
    render(entry);
  }
  try {
    const results = await askWorker<string[]>({ type: 'translate', texts: batch.map((e) => e.source), from: 'auto', to: 'vi' });
    batch.forEach((entry, i) => {
      entry.result = results[i] ?? '';
      entry.status = 'done';
    });
  } catch (error) {
    for (const entry of batch) entry.status = 'failed';
    toast(errorText(error), 'error');
  }
  batch.forEach(render);
}

function drop(el: HTMLElement) {
  entries.get(el)?.box.remove();
  entries.delete(el);
}

export function scanTranslations() {
  for (const [el, entry] of entries) {
    // Sites recycle elements for other comments. A stale translation must not stay under new text.
    if (!el.isConnected || !entry.box.isConnected || textOf(el) !== entry.source) drop(el);
  }
  if (!enabled() || !state.settings.translate.inline) {
    [...entries.keys()].forEach(drop);
    return;
  }
  const targets = [
    ...document.querySelectorAll<HTMLElement>(site.caption),
    ...[...document.querySelectorAll<HTMLElement>(site.comment)].map(commentBody),
  ];
  const fresh: Entry[] = [];
  for (const el of targets) {
    if (!el || entries.has(el)) continue;
    const source = textOf(el);
    if (!hasForeignScript(source)) continue;
    const box = document.createElement('div');
    box.className = 'tu-tr';
    anchorOf(el).after(box);
    const entry: Entry = { source, box, status: 'idle', result: '' };
    entries.set(el, entry);
    render(entry);
    fresh.push(entry);
  }
  if (state.settings.translate.auto) void run(fresh);
}

export function toggleAutoTranslate() {
  const auto = !state.settings.translate.auto;
  void patchSettings('translate', auto ? { auto, inline: true } : { auto });
  toast(auto ? 'Đang dịch mô tả và bình luận' : 'Đã tắt dịch tự động');
  if (auto) void run([...entries.values()].filter((e) => e.status === 'idle' || e.status === 'failed'));
}

/* Search: type Vietnamese, search Douyin in Chinese. */
const SEARCH_INPUT = '[data-e2e="searchbar-input"]';

async function searchTranslated(query: string) {
  toast('Đang dịch từ khóa…');
  let keyword = query;
  try {
    [keyword = query] = await askWorker<string[]>({ type: 'translate', texts: [query], from: 'vi', to: 'zh-CN' });
  } catch (error) {
    toast(`${errorText(error)} Tìm bằng từ khóa gốc.`, 'error');
  }
  location.assign(`https://www.douyin.com/search/${encodeURIComponent(keyword)}`);
}

export function startSearchTranslation() {
  if (platform !== 'douyin') return;
  const intercept = (event: Event, input: HTMLInputElement | null) => {
    const query = input?.value.trim() ?? '';
    if (!enabled() || !state.settings.translate.search || !shouldTranslateQuery(query)) return;
    event.preventDefault();
    event.stopImmediatePropagation();
    void searchTranslated(query);
  };
  window.addEventListener('keydown', (event) => {
    const input = event.composedPath()[0];
    // Enter also confirms a word in Vietnamese and Chinese input methods.
    if (event.key !== 'Enter' || event.isComposing || !(input instanceof HTMLInputElement) || !input.matches(SEARCH_INPUT)) return;
    intercept(event, input);
  }, true);
  window.addEventListener('click', (event) => {
    if (!(event.target instanceof Element) || !event.target.closest('[data-e2e="searchbar-button"]')) return;
    intercept(event, document.querySelector<HTMLInputElement>(SEARCH_INPUT));
  }, true);
}
