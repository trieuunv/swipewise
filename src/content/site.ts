import { platform, store } from './context';

/** Every selector that depends on the sites' markup lives here. */
const SELECTORS = {
  tiktok: {
    feedItem: '[data-e2e="recommend-list-item-container"], article',
    next: '[data-e2e="feed-navigation-next"], [data-e2e="arrow-right"]',
    caption: '[data-e2e="video-desc"], [data-e2e="browse-video-desc"]',
    comment: '[data-e2e^="comment-level-"]',
    grid: '[data-e2e="user-post-item-list"]',
    card: '[data-e2e="user-post-item"], [data-e2e="search_top-item"], [data-e2e="search_video-item"], [data-e2e="explore-item"]',
    title: '[data-e2e="user-title"]',
  },
  douyin: {
    feedItem: '[data-e2e="feed-active-video"], [data-e2e="feed-item"], [data-e2e="feed-live"], [data-e2e="player-container"]',
    next: '[data-e2e="video-switch-next-arrow"], .xgplayer-playswitch-next',
    caption: '[data-e2e="video-desc"], [data-e2e="detail-video-info"] h1',
    comment: '[data-e2e="comment-item"]',
    grid: '[data-e2e="user-post-list"] [data-e2e="scroll-list"]',
    card: '[data-e2e="scroll-list"] > li, .search-result-card',
    title: '[data-e2e="user-info"] h1',
  },
}[platform];

export const site = SELECTORS;

const ID_IN_PATH = /\/(?:video|photo|note)\/(\d+)/;
export const idFromHref = (href: string | null | undefined) => (href && ID_IN_PATH.exec(href)?.[1]) || null;

export function idFromLocation(): string | null {
  return new URLSearchParams(location.search).get('modal_id') ?? idFromHref(location.pathname);
}

export const cardId = (card: Element) =>
  idFromHref((card.matches('a') ? card : card.querySelector('a[href*="/video/"], a[href*="/photo/"], a[href*="/note/"]'))?.getAttribute('href'));

export function isProfile(): boolean {
  return platform === 'tiktok' ? /^\/@[^/]+\/?$/.test(location.pathname) : location.pathname.startsWith('/user/');
}

export interface FeedItem {
  video: HTMLVideoElement | null;
  container: HTMLElement | null;
  id: string | null;
}

function visibleArea(el: Element): number {
  const r = el.getBoundingClientRect();
  const w = Math.min(r.right, innerWidth) - Math.max(r.left, 0);
  const h = Math.min(r.bottom, innerHeight) - Math.max(r.top, 0);
  return w > 0 && h > 0 ? w * h : 0;
}

/** The video being watched: the one filling most of the viewport. Grid previews are too small to count. */
function activeVideo(): HTMLVideoElement | null {
  let best: HTMLVideoElement | null = null;
  let bestArea = 0;
  for (const video of document.querySelectorAll('video')) {
    if (video.getBoundingClientRect().height < innerHeight * 0.35) continue;
    const area = visibleArea(video) * (video.paused ? 1 : 1.2);
    if (area > bestArea) [best, bestArea] = [video, area];
  }
  return best;
}

/** Photo posts carry no id in the feed markup, so they are recognised by their caption. */
function idByCaption(container: HTMLElement): string | null {
  // One TikTok layout draws the caption outside the feed item.
  const captions = [...document.querySelectorAll(site.caption)].filter((el) => visibleArea(el) > 0);
  const text = [container, ...captions].map((el) => el.textContent).join(' ');
  return store.all().find((v) => v.caption.length > 5 && text.includes(v.caption.slice(0, 24).trim()))?.id ?? null;
}

export function currentItem(): FeedItem {
  const video = activeVideo();
  const origin = video ?? document.elementFromPoint(innerWidth / 2, innerHeight / 2);
  const container = origin?.closest<HTMLElement>(site.feedItem) ?? null;
  const marked =
    platform === 'tiktok'
      ? /(\d{15,})$/.exec((video?.closest('[id^="xgwrapper-"]') ?? container?.querySelector('[id^="xgwrapper-"]'))?.id ?? '')?.[1]
      : container?.closest<HTMLElement>('[data-e2e-vid]')?.dataset.e2eVid ?? container?.querySelector<HTMLElement>('[data-e2e-vid]')?.dataset.e2eVid;
  const id = marked || idFromLocation() || (container && !isProfile() ? idByCaption(container) : null);
  return { video, container, id };
}

function pressArrowDown() {
  const init = { key: 'ArrowDown', code: 'ArrowDown', keyCode: 40, which: 40, bubbles: true, cancelable: true };
  for (const type of ['keydown', 'keyup']) document.body.dispatchEvent(new KeyboardEvent(type, init));
}

function clickNext() {
  [...document.querySelectorAll<HTMLElement>(site.next)].find((el) => visibleArea(el) > 0)?.click();
}

function scrollToNext() {
  const items = [...document.querySelectorAll<HTMLElement>(site.feedItem)];
  const { container } = currentItem();
  if (container) items[items.indexOf(container) + 1]?.scrollIntoView();
}

let advancing = false;

/** Tries one way at a time until the video changes. TikTok ignores scripted clicks on its next button. */
export async function goNext() {
  if (advancing) return;
  advancing = true;
  const before = currentItem();
  const steps = platform === 'tiktok' ? [pressArrowDown, scrollToNext, clickNext] : [clickNext, pressArrowDown, scrollToNext];
  try {
    for (const step of steps) {
      step();
      // Return as soon as the video changes: the next one may be an ad that has to be skipped too.
      for (let i = 0; i < 12; i++) {
        await new Promise((resolve) => setTimeout(resolve, 100));
        const now = currentItem();
        if (now.id !== before.id || now.container !== before.container) return;
      }
      // A hidden tab does not scroll, so its result cannot be judged and a retry could skip a video.
      if (document.hidden) return;
    }
  } finally {
    advancing = false;
  }
}

export const isEditable = (target: EventTarget | undefined) =>
  target instanceof HTMLElement && (target.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(target.tagName));
