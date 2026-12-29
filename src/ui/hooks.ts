import { useEffect, useState } from 'react';
import { listBookmarks, onBookmarks } from '../shared/bookmarks';
import { loadSettings, onSettings, type Settings } from '../shared/settings';
import type { Bookmark, PageRequest, PageState } from '../shared/types';

export function useSettings(): Settings | null {
  const [settings, setSettings] = useState<Settings | null>(null);
  useEffect(() => {
    void loadSettings().then(setSettings);
    return onSettings(setSettings);
  }, []);
  return settings;
}

export function useBookmarks(): Bookmark[] | null {
  const [bookmarks, setBookmarks] = useState<Bookmark[] | null>(null);
  useEffect(() => {
    const load = () => void listBookmarks().then(setBookmarks);
    load();
    return onBookmarks(load);
  }, []);
  return bookmarks;
}

/** The tab the popup acts on. `?tab=` lets the popup page be opened in a tab of its own. */
export async function targetTab(): Promise<number | undefined> {
  const id = Number(new URLSearchParams(location.search).get('tab'));
  return id || (await chrome.tabs.query({ active: true, currentWindow: true }))[0]?.id;
}

/** Asks the active tab. Null when that tab is not TikTok or Douyin. */
export async function askPage(message: PageRequest): Promise<PageState | null> {
  try {
    const tabId = await targetTab();
    return tabId === undefined ? null : ((await chrome.tabs.sendMessage(tabId, message)) ?? null);
  } catch {
    return null;
  }
}

/** undefined while loading. */
export function usePage(interval: number) {
  const [page, setPage] = useState<PageState | null | undefined>(undefined);
  useEffect(() => {
    const load = () => void askPage({ type: 'page:get' }).then(setPage);
    load();
    const timer = setInterval(load, interval);
    return () => clearInterval(timer);
  }, [interval]);
  return { page, reload: () => void askPage({ type: 'page:get' }).then(setPage), send: async (message: PageRequest) => setPage(await askPage(message)) };
}

export function saveFile(content: string, filename: string, type: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([content], { type }));
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 10_000);
}
