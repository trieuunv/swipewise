import { ANTI_PAUSE_ATTR, CHANNEL, type BridgeMessage } from '../shared/bridge';
import { extractVideos } from '../shared/extract';
import { ACTIONS, comboFromEvent } from '../shared/hotkeys';
import { loadSettings, onSettings, type Settings } from '../shared/settings';
import { startClean, stopClean, toggleClean } from './clean';
import { enabled, platform, state, store } from './context';
import { actions, handleDockKey, renderDock, saveCurrent, startDock } from './dock';
import { download } from './download';
import { scanFilters, startFiltering } from './filtering';
import pageCss from './page.css?inline';
import { applySettings, startPlayer, togglePip } from './player';
import { paintProfile, startProfile } from './profile';
import { isEditable } from './site';
import { scanTranslations, startSearchTranslation } from './translate';
import type { PageAction } from '../shared/types';

// Listeners go in at document_start, ahead of the site's own.
window.addEventListener('message', (event: MessageEvent<BridgeMessage>) => {
  if (event.source !== window || event.data?.channel !== CHANNEL) return;
  const { source, path, body } = event.data;
  store.add(extractVideos(body, platform), source === 'post' || source === 'liked' ? source : 'other', String(path));
});

function onKey(event: KeyboardEvent) {
  if (handleDockKey(event) || !enabled() || event.type !== 'keydown' || event.repeat || isEditable(event.composedPath()[0])) return;
  const combo = comboFromEvent(event);
  const action = combo && ACTIONS.find((name) => state.settings.hotkeys[name] === combo);
  if (!action) return;
  event.preventDefault();
  event.stopImmediatePropagation();
  actions[action]();
}
for (const type of ['keydown', 'keyup', 'keypress'] as const) window.addEventListener(type, onKey, true);
startSearchTranslation();

/**
 * The popup calls this through chrome.scripting.executeScript, which runs in this same isolated world.
 * The page's own scripts cannot see it. The popup's click still counts as user activation here.
 */
(globalThis as { swipewiseRun?: (request: PageAction) => void }).swipewiseRun = (request) => {
  if (!enabled()) return;
  if (request.action === 'pip') void togglePip();
  else if (request.action === 'clean') toggleClean();
  else if (request.action === 'download') void download(request.kind);
  else if (request.action === 'bookmark') void saveCurrent(request);
};

function useSettings(settings: Settings) {
  state.settings = settings;
  document.documentElement.setAttribute(ANTI_PAUSE_ATTR, enabled() && settings.player.antiPause ? 'on' : 'off');
  if (!enabled()) stopClean();
  applySettings();
}

/** Data the server embedded in the page never passes through fetch. */
function readEmbeddedData() {
  const script = document.getElementById('__UNIVERSAL_DATA_FOR_REHYDRATION__') ?? document.getElementById('RENDER_DATA');
  if (!script?.textContent) return;
  try {
    const raw = script.textContent;
    const data: unknown = JSON.parse(raw.startsWith('%') ? decodeURIComponent(raw) : raw);
    store.add(extractVideos(data, platform), 'other', location.pathname);
  } catch {
    // The format changed. Videos are still collected from network responses.
  }
}

function scan() {
  scanTranslations();
  scanFilters();
  paintProfile();
}

let scheduled = false;
function scheduleScan() {
  if (scheduled) return;
  scheduled = true;
  setTimeout(() => {
    scheduled = false;
    scan();
  }, 350);
}

async function start() {
  useSettings(await loadSettings());
  if (document.readyState === 'loading') {
    await new Promise((resolve) => document.addEventListener('DOMContentLoaded', resolve, { once: true }));
  }
  const style = document.createElement('style');
  style.textContent = pageCss;
  document.head.append(style);
  readEmbeddedData();
  await startDock();
  startClean();
  startFiltering();
  startProfile();
  startPlayer();
  onSettings((settings) => {
    useSettings(settings);
    renderDock();
    scheduleScan();
  });
  store.onChange(() => {
    renderDock();
    scheduleScan();
  });
  new MutationObserver(scheduleScan).observe(document.body, { childList: true, subtree: true });
  scan();
}
void start();
