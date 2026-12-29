import { matchKeyword, skipReason } from '../shared/filter';
import { enabled, platform, state, store } from './context';
import { current, onItem } from './player';
import { cardId, goNext, idFromLocation, site } from './site';
import { toast } from './toast';

const ATTR = 'data-tu-filtered';
const AD_LABELS = new Set(['广告', 'sponsored', 'promoted', 'ad', 'được tài trợ', 'quảng cáo', 'nội dung quảng cáo']);

/** Each item is skipped once, so scrolling back to it on purpose works. */
const skippedIds = new Set<string>();
const skippedElements = new WeakSet<Element>();
/** The video the user opened on purpose is never skipped. */
let openedId = idFromLocation();
let lastPath = location.pathname;

function reasonFromPage(container: HTMLElement, id: string | null): string | null {
  const { filter } = state.settings;
  if (filter.live) {
    const isLive = platform === 'douyin' ? container.matches('[data-e2e="feed-live"]') || !!container.querySelector('[data-e2e="feed-live"]') : !id && !!container.querySelector('a[href*="/live"]');
    if (isLive) return 'livestream';
  }
  if (filter.ads) {
    for (const el of container.querySelectorAll('span, p, a, div')) {
      if (!el.childElementCount && AD_LABELS.has(el.textContent!.trim().toLowerCase())) return 'quảng cáo';
    }
  }
  const caption = container.querySelector(site.caption)?.textContent ?? '';
  const keyword = matchKeyword(caption, filter.keywords);
  return keyword ? `từ khóa “${keyword}”` : null;
}

function checkCurrent() {
  const isDetail = (path: string) => /\/(video|photo|note)\//.test(path);
  if (location.pathname !== lastPath) {
    if (!isDetail(lastPath) && isDetail(location.pathname)) openedId = idFromLocation();
    lastPath = location.pathname;
  }
  const { container, id } = current();
  if (!enabled() || !container || (id && (id === openedId || skippedIds.has(id))) || (!id && skippedElements.has(container))) return;
  const video = store.get(id);
  const reason = (video && skipReason(video, state.settings.filter)) ?? reasonFromPage(container, id);
  if (!reason) return;
  if (id) skippedIds.add(id);
  else skippedElements.add(container);
  toast(`Đã bỏ qua ${reason}`);
  void goNext();
}

export function scanFilters() {
  if (!enabled()) return void document.querySelectorAll(`[${ATTR}]`).forEach((el) => el.removeAttribute(ATTR));
  const { keywords } = state.settings.filter;
  const mark = (el: Element, hide: boolean) => {
    if (hide !== el.hasAttribute(ATTR)) el.toggleAttribute(ATTR, hide);
  };
  for (const comment of document.querySelectorAll<HTMLElement>(site.comment)) {
    // On Douyin a comment element also contains its replies, so only its own text counts.
    const own = platform === 'douyin' ? comment.querySelector('.comment-item-info-wrap')?.nextElementSibling : comment;
    const target = platform === 'douyin' ? comment : comment.closest('[class*="DivCommentItem"], [class*="DivCommentObject"]') ?? comment;
    mark(target, !!matchKeyword(own?.textContent ?? '', keywords));
  }
  for (const card of document.querySelectorAll<HTMLElement>(site.card)) {
    const caption = store.get(cardId(card))?.caption ?? '';
    const alt = card.querySelector('img')?.alt ?? '';
    mark(card, !!matchKeyword(`${caption} ${alt} ${card.textContent}`, keywords));
  }
  checkCurrent();
}

export function startFiltering() {
  // Give the item's own markup a moment to appear before judging it.
  onItem(() => setTimeout(checkCurrent, 250));
}
