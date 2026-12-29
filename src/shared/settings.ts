import type { Action } from './hotkeys';

export interface Settings {
  /** Off means the sites behave as if the extension were not installed. */
  general: { enabled: boolean };
  player: {
    antiPause: boolean;
    speed: number;
    autoScroll: boolean;
    volumeWheel: boolean;
    wheelModifier: 'none' | 'alt' | 'shift';
    volumeStep: number;
    showDock: boolean;
  };
  hotkeys: Record<Action, string>;
  translate: { inline: boolean; auto: boolean; search: boolean };
  filter: { ads: boolean; shop: boolean; live: boolean; keywords: string[] };
  download: { preferH264: boolean; zip: boolean; filename: string };
  analytics: { multiplier: number; badges: boolean };
}

export const DEFAULTS: Settings = {
  general: { enabled: true },
  player: {
    antiPause: true, speed: 1, autoScroll: false, volumeWheel: false, wheelModifier: 'none', volumeStep: 5, showDock: true,
  },
  // Shift combos: both sites already use bare letters, and Alt combos clash with browser menus.
  hotkeys: {
    speedUp: 'Shift+Period', speedDown: 'Shift+Comma', speedReset: 'Shift+Slash', autoScroll: 'Shift+KeyA',
    pip: 'Shift+KeyP', clean: 'Shift+KeyC', translate: 'Shift+KeyT', bookmark: 'Shift+KeyB', download: 'Shift+KeyD',
  },
  translate: { inline: true, auto: false, search: true },
  filter: { ads: true, shop: false, live: true, keywords: [] },
  download: { preferH264: true, zip: true, filename: '{author}_{date}_{id}' },
  analytics: { multiplier: 2, badges: true },
};

export const SPEED_MIN = 0.5;
export const SPEED_MAX = 3;
export const SPEED_STEP = 0.05;
export const HOTKEY_SPEED_STEP = 0.25;

export function clampSpeed(value: number): number {
  if (!Number.isFinite(value)) return 1;
  return Math.round(Math.min(SPEED_MAX, Math.max(SPEED_MIN, value)) * 100) / 100;
}

/** Fills in anything missing, so settings saved by an older version keep working. */
export function mergeSettings(saved: unknown): Settings {
  const source = (saved && typeof saved === 'object' ? saved : {}) as Record<string, object>;
  const merged = Object.fromEntries(
    Object.entries(DEFAULTS).map(([section, value]) => [section, { ...value, ...source[section] }]),
  ) as unknown as Settings;
  merged.player.speed = clampSpeed(merged.player.speed);
  return merged;
}

const KEY = 'settings';

export async function loadSettings(): Promise<Settings> {
  return mergeSettings((await chrome.storage.local.get(KEY))[KEY]);
}

let queue: Promise<unknown> = Promise.resolve();

/** Changes one section. Calls are queued so quick successive changes do not overwrite each other. */
export function patchSettings<K extends keyof Settings>(section: K, patch: Partial<Settings[K]>): Promise<void> {
  const run = queue.then(async () => {
    const current = await loadSettings();
    await chrome.storage.local.set({ [KEY]: { ...current, [section]: { ...current[section], ...patch } } });
  });
  queue = run.catch(() => undefined);
  return run;
}

export function onSettings(listener: (settings: Settings) => void): () => void {
  const handler = (changes: Record<string, chrome.storage.StorageChange>, area: string) => {
    if (area === 'local' && changes[KEY]) listener(mergeSettings(changes[KEY].newValue));
  };
  chrome.storage.onChanged.addListener(handler);
  return () => chrome.storage.onChanged.removeListener(handler);
}
