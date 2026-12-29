import { isMediaUrl } from '../shared/media';
import { parseGoogle } from '../shared/translate';
import { loadSettings, onSettings } from '../shared/settings';
import type { Reply, WorkerRequest } from '../shared/types';

const cache = new Map<string, string>();
const CACHE_LIMIT = 2000;

async function translateOne(text: string, from: string, to: string): Promise<string> {
  const key = `${from}>${to}:${text}`;
  const hit = cache.get(key);
  if (hit !== undefined) return hit;
  const response = await fetch(`https://translate.googleapis.com/translate_a/single?client=gtx&dt=t&sl=${from}&tl=${to}`, {
    method: 'POST',
    body: new URLSearchParams({ q: text }),
    credentials: 'omit',
  });
  if (response.status === 429) throw new Error('Google Dịch đang giới hạn lượt dùng. Thử lại sau ít phút.');
  if (!response.ok) throw new Error(`Google Dịch báo lỗi ${response.status}.`);
  const result = parseGoogle(await response.json());
  if (cache.size >= CACHE_LIMIT) cache.delete(cache.keys().next().value!);
  cache.set(key, result);
  return result;
}

async function translateAll(texts: string[], from: string, to: string): Promise<string[]> {
  const results: string[] = new Array(texts.length);
  let next = 0;
  const worker = async () => {
    while (next < texts.length) {
      const index = next++;
      results[index] = await translateOne(texts[index]!.slice(0, 4000), from, to);
    }
  };
  await Promise.all(Array.from({ length: 4 }, worker));
  return results;
}

async function handle(message: WorkerRequest, sender: chrome.runtime.MessageSender): Promise<unknown> {
  switch (message.type) {
    case 'translate':
      return translateAll(message.texts, message.from, message.to);
    case 'download':
      if (!isMediaUrl(message.url)) throw new Error('Liên kết tải không hợp lệ.');
      return chrome.downloads.download({ url: message.url, filename: message.filename });
    case 'panel:open':
      if (sender.tab?.windowId !== undefined) await chrome.sidePanel.open({ windowId: sender.tab.windowId });
      return null;
  }
}

/** A short mark on the toolbar icon while the master switch is off. */
async function showState() {
  const { enabled } = (await loadSettings()).general;
  await chrome.action.setBadgeText({ text: enabled ? '' : 'Tắt' });
  await chrome.action.setBadgeBackgroundColor({ color: '#56616b' });
}
void showState();
onSettings(() => void showState());

chrome.runtime.onMessage.addListener((message: WorkerRequest, sender, sendResponse: (reply: Reply<unknown>) => void) => {
  handle(message, sender).then(
    (data) => sendResponse({ ok: true, data }),
    (error: unknown) => sendResponse({ ok: false, error: error instanceof Error ? error.message : String(error) }),
  );
  return true;
});
