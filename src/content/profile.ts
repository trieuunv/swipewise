import { analyse, sortVideos } from '../shared/analytics';
import type { PageRequest, PageState, SortState } from '../shared/types';
import { enabled, platform, state, store } from './context';
import { nowState } from './dock';
import { cardId, isProfile, site } from './site';

let sort: SortState | null = null;
let collecting = false;
let sortedPath = '';

const grid = () => document.querySelector<HTMLElement>(site.grid);

function channelVideos() {
  const videos = store.list('post');
  // A slow response from the previous profile can land after the user has moved on.
  const owner = decodeURIComponent(location.pathname.split('/')[platform === 'tiktok' ? 1 : 2] ?? '').replace(/^@/, '').toLowerCase();
  if (!owner || owner === 'self') return videos;
  return videos.filter((v) => (platform === 'tiktok' ? v.author.handle : v.author.id).toLowerCase() === owner);
}

/** Reorders with CSS only. Moving nodes would break the site's React tree. */
function paintOrder(container: HTMLElement) {
  if (sort && sortedPath !== location.pathname) sort = null;
  const active = sort && !collecting && enabled() ? sort : null;
  container.toggleAttribute('data-tu-sorted', !!active);
  const rank = new Map(active ? sortVideos(channelVideos(), active).map((v, i) => [v.id, i]) : []);
  for (const child of container.children as HTMLCollectionOf<HTMLElement>) {
    if (!active) {
      if (child.style.order) child.style.order = '';
      continue;
    }
    // Off-screen cards may be emptied by the site. They keep the place they had.
    const id = cardId(child);
    if (id) child.style.order = String(rank.get(id) ?? 99_999);
    else child.style.order ||= '99999';
  }
}

function paintBadges(container: HTMLElement) {
  const { multiplier, badges } = state.settings.analytics;
  const { outliers, metric } = analyse(badges && enabled() ? channelVideos() : [], multiplier);
  for (const child of container.children as HTMLCollectionOf<HTMLElement>) {
    const ratio = outliers.get(cardId(child) ?? '');
    let badge = child.querySelector<HTMLElement>(':scope > .tu-badge');
    if (!ratio) {
      badge?.remove();
      continue;
    }
    if (!badge) {
      badge = document.createElement('div');
      badge.className = 'tu-badge';
      child.append(badge);
      child.setAttribute('data-tu-badged', '');
    }
    const label = `${ratio.toFixed(1)}× TB`;
    if (badge.textContent !== label) badge.textContent = label;
    badge.title = `Gấp ${ratio.toFixed(1)} lần ${metric === 'views' ? 'lượt xem' : 'lượt thích'} trung bình của kênh`;
  }
}

export function paintProfile() {
  const container = isProfile() ? grid() : null;
  if (!container) return;
  paintOrder(container);
  paintBadges(container);
}

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/** Scrolls the profile to the end so the site itself loads every video. */
async function collect() {
  if (collecting) return;
  collecting = true;
  paintProfile();
  const path = location.pathname;
  let idleRounds = 0;
  while (collecting && idleRounds < 5 && location.pathname === path) {
    const before = channelVideos().length;
    const last = grid()?.lastElementChild;
    last?.scrollIntoView({ block: 'start' });
    await wait(400);
    last?.scrollIntoView({ block: 'end' });
    await wait(900);
    idleRounds = channelVideos().length > before ? 0 : idleRounds + 1;
  }
  collecting = false;
  paintProfile();
}

function pageState(): PageState {
  return {
    now: nowState(),
    platform,
    isProfile: isProfile(),
    profileName: document.querySelector(site.title)?.textContent?.trim() || channelVideos()[0]?.author.name || '',
    channel: isProfile() ? channelVideos() : [],
    liked: store.list('liked'),
    all: store.all(),
    sort: sortedPath === location.pathname ? sort : null,
    collecting,
  };
}

export function startProfile() {
  chrome.runtime.onMessage.addListener((message: PageRequest, _sender, sendResponse) => {
    if (message.type === 'page:sort') {
      sort = message.sort;
      sortedPath = location.pathname;
      paintProfile();
    } else if (message.type === 'page:collect') {
      if (message.run) void collect();
      else collecting = false;
    }
    sendResponse(pageState());
  });
}
