import { chromium, expect, test as base, type BrowserContext, type Page } from '@playwright/test';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { awemeItem, tiktokItem } from '../fixtures';

const test = base.extend<{ context: BrowserContext; extensionId: string }>({
  context: async ({}, use) => {
    const dist = resolve('dist');
    const context = await chromium.launchPersistentContext('', {
      timezoneId: 'Asia/Ho_Chi_Minh',
      channel: 'chromium',
      viewport: { width: 1280, height: 800 },
      args: [`--disable-extensions-except=${dist}`, `--load-extension=${dist}`, '--autoplay-policy=no-user-gesture-required'],
    });
    await use(context);
    await context.close();
  },
  extensionId: async ({ context }, use) => {
    const worker = context.serviceWorkers()[0] ?? (await context.waitForEvent('serviceworker'));
    await use(worker.url().split('/')[2]!);
  },
});

/** A silent WAV: every browser build can play it in a <video>. */
function wav(seconds: number): Buffer {
  const rate = 8000;
  const data = Buffer.alloc(rate * seconds, 128);
  const head = Buffer.alloc(44);
  head.write('RIFF', 0); head.writeUInt32LE(36 + data.length, 4); head.write('WAVEfmt ', 8);
  head.writeUInt32LE(16, 16); head.writeUInt16LE(1, 20); head.writeUInt16LE(1, 22);
  head.writeUInt32LE(rate, 24); head.writeUInt32LE(rate, 28); head.writeUInt16LE(1, 32); head.writeUInt16LE(8, 34);
  head.write('data', 36); head.writeUInt32LE(data.length, 40);
  return Buffer.concat([head, data]);
}
const mp4 = Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from('ftypisom'), Buffer.alloc(200)]);
const jpg = readFileSync(resolve('public/icons/16.png'));

const ID = (n: number) => `772187211625732840${n}`;

const feed = `<!doctype html><meta charset=utf8><title>feed</title><style>body{margin:0}#list{height:100vh;overflow:auto;scroll-snap-type:y mandatory}
article{height:100vh;position:relative}video{width:420px;height:760px;background:#345}</style><div id=list>${[1, 2, 3, 4]
  .map((n) => `<article data-e2e="recommend-list-item-container" id="a${n}"><section style="position:relative"><div id="xgwrapper-0-${ID(n)}"><video src="/v.wav?${n}" ${n === 1 ? 'autoplay' : ''}></video><canvas class="picture" width="10" height="10"></canvas></div>
  <div class="overlay" style="position:absolute;bottom:0;left:0"><div data-e2e="video-desc">${n === 1 ? '你好世界' : 'caption ' + n}</div></div></section></article>`).join('')}</div>
<div class="chrome" style="position:fixed;inset:0;pointer-events:none"></div>
<button data-e2e="feed-navigation-next" style="position:fixed;right:9px;top:300px">next</button>
<script>
let i=0;const arts=[...document.querySelectorAll('article')];
const next=()=>{arts[i].querySelector('video').pause();i=Math.min(i+1,3);arts[i].scrollIntoView();arts[i].querySelector('video').play()};
// Like the real site: scripted clicks on the button do nothing, the arrow key works.
document.querySelector('button').onclick=e=>e.isTrusted&&next();document.addEventListener('keydown',e=>e.key==='ArrowDown'&&next());
window.seen=[];document.addEventListener('visibilitychange',()=>seen.push('vis'));document.addEventListener('keydown',e=>seen.push(e.key),true);
fetch('/api/recommend/item_list/?count=4');
</script>`;

const profile = `<!doctype html><meta charset=utf8><h1 data-e2e="user-title">tiktok</h1><div data-e2e="user-post-item-list" style="display:grid;grid-template-columns:repeat(4,200px)">${[1, 2, 3, 4]
  .map((n) => `<div id="grid-${n}"><div data-e2e="user-post-item" style="height:200px"><a href="/@tiktok/video/${ID(n)}">v${n}</a></div></div>`).join('')}</div><script>fetch('/api/post/item_list/')</script>`;

async function mockTikTok(context: BrowserContext, items: object[]) {
  await context.route(/tiktok(cdn)?\.com/, async (route) => {
    const url = new URL(route.request().url());
    const headers = { 'access-control-allow-origin': 'https://www.tiktok.com', 'access-control-allow-credentials': 'true' };
    if (url.pathname.includes('/api/')) return route.fulfill({ json: { itemList: items } });
    if (url.pathname === '/v.wav') return route.fulfill({ body: wav(4), contentType: 'audio/wav' });
    if (url.pathname.endsWith('.mp4')) return route.fulfill({ body: mp4, contentType: 'video/mp4', headers });
    if (url.pathname.endsWith('.jpeg')) return route.fulfill({ body: jpg, contentType: 'image/png', headers });
    return route.fulfill({ body: url.pathname.startsWith('/@') ? profile : feed, contentType: 'text/html' });
  });
}
const items = (extra: Record<number, object> = {}) =>
  [1, 2, 3, 4].map((n) => tiktokItem({ id: ID(n), desc: `caption ${n}`, stats: { playCount: n === 3 ? 9000 : 1000, diggCount: n * 10, commentCount: 1 }, statsV2: {}, ...extra[n] }));

const setSettings = (page: Page, settings: object) => page.evaluate((s) => (globalThis as any).chrome.storage.local.set({ settings: s }), settings);
async function options(context: BrowserContext, id: string) {
  const page = await context.newPage();
  await page.goto(`chrome-extension://${id}/options.html`);
  return page;
}
/** Families of the glyphs actually drawn, including any fallback. */
async function fontsUsed(page: Page, selector: string) {
  await page.evaluate(() => document.fonts.ready);
  const cdp = await page.context().newCDPSession(page);
  await cdp.send('DOM.enable');
  await cdp.send('CSS.enable');
  const { root } = await cdp.send('DOM.getDocument', { depth: -1 });
  const { nodeIds } = await cdp.send('DOM.querySelectorAll', { nodeId: root.nodeId, selector: `${selector} *` });
  const names = new Set<string>();
  for (const nodeId of nodeIds) {
    const { fonts } = await cdp.send('CSS.getPlatformFontsForNode', { nodeId });
    for (const font of fonts) names.add(font.familyName);
  }
  return [...names];
}
const inView = (page: Page) => page.evaluate(() => [...document.querySelectorAll('article')].find((a) => Math.abs(a.getBoundingClientRect().top) < 50)?.id);

test('player: speed, volume wheel, clean mode, hidden visibility', async ({ context }) => {
  await mockTikTok(context, items());
  const page = await context.newPage();
  await page.goto('https://www.tiktok.com/foryou');
  await context.serviceWorkers()[0]!.evaluate(() => chrome.storage.local.set({ settings: { player: { volumeWheel: true } } }));
  const speed = page.locator('.speed');
  await expect(speed).toHaveText('1×');

  await page.keyboard.press('Shift+Period');
  await expect(speed).toHaveText('1.25×');
  await expect.poll(() => page.evaluate(() => document.querySelector('video')!.playbackRate)).toBe(1.25);
  expect(await page.evaluate(() => (window as any).seen)).not.toContain('>');

  await page.mouse.move(200, 300);
  await page.mouse.wheel(0, 100);
  await expect(page.locator('.toast')).toHaveText('Âm lượng 95%');
  expect(await page.evaluate(() => document.querySelector('#list')!.scrollTop)).toBe(0);

  await page.keyboard.press('Shift+C');
  await expect(page.locator('.overlay').first()).toHaveCSS('opacity', '0');
  await expect(page.locator('.chrome')).toHaveCSS('opacity', '0');
  await expect(page.locator('.picture').first()).toHaveCSS('opacity', '1');
  await page.keyboard.press('Shift+C');
  await expect(page.locator('.overlay').first()).toHaveCSS('opacity', '1');

  const visibility = await page.evaluate(() => {
    document.dispatchEvent(new Event('visibilitychange', { bubbles: true }));
    return [document.hidden, document.visibilityState, (window as any).seen.includes('vis')];
  });
  expect(visibility).toEqual([false, 'visible', false]);
});

test('auto-scroll moves on at the end, ads and keywords are skipped once', async ({ context, extensionId }) => {
  await mockTikTok(context, items({ 2: { isAd: true }, 3: { desc: 'mua ngay' } }));
  const opts = await options(context, extensionId);
  await setSettings(opts, { player: { autoScroll: true, speed: 2 }, filter: { keywords: ['Mua Ngay'] } });
  const page = await context.newPage();
  await page.goto('https://www.tiktok.com/foryou');
  // Tight limit: watching the ad to its end instead of skipping it would take longer.
  await expect.poll(() => inView(page), { timeout: 4500, intervals: [100] }).toBe('a4');
  // Going back on purpose must not bounce forward again.
  await page.evaluate(() => { document.querySelectorAll('video').forEach((v) => v.pause()); document.querySelector('#a2')!.scrollIntoView(); });
  await page.waitForTimeout(1500);
  expect(await inView(page)).toBe('a2');
});

test('download, bookmark and library', async ({ context, extensionId }) => {
  await mockTikTok(context, items());
  const page = await context.newPage();
  await page.goto('https://www.tiktok.com/foryou');
  await expect(page.locator('.speed')).toBeVisible();
  await page.locator('[data-action="download"]').click();
  await expect(page.locator('.menu')).toContainText('720×1280');
  const [file] = await Promise.all([page.waitForEvent('download'), page.getByText('Video không watermark').click()]);
  expect(file.suggestedFilename()).toBe(`tiktok_2026-12-22_${ID(1)}.mp4`);

  await page.keyboard.press('Shift+B');
  await page.locator('.pop input[type=text]').fill('Nấu ăn, mẹo');
  await page.locator('.pop textarea').fill('xem lại đoạn này');
  expect((await page.evaluate(() => (window as any).seen)) as string[]).not.toContain('x');
  await page.locator('.pop .primary').click();
  await expect(page.locator('.toast')).toHaveText('Đã lưu vào thư viện');

  const panel = await context.newPage();
  await panel.goto(`chrome-extension://${extensionId}/panel.html`);
  await panel.getByRole('tab', { name: 'Thư viện' }).click();
  await expect(panel.getByText('xem lại đoạn này')).toBeVisible();
  await panel.getByRole('button', { name: '#nấu ăn' }).click();
  await panel.getByLabel('Lọc theo nhãn').click();
  await panel.getByRole('option', { name: 'Mọi nhãn' }).click();
  await expect(panel.getByLabel('Lọc theo nhãn')).toHaveText('Mọi nhãn');
  await panel.getByRole('button', { name: 'Xóa' }).click();
  await expect(panel.getByText('Thư viện đang trống')).toBeVisible();
  await panel.getByRole('button', { name: 'Hoàn tác' }).click();
  await expect(panel.getByText('xem lại đoạn này')).toBeVisible();
});

test('profile: outlier badge and in-page sort', async ({ context, extensionId }) => {
  await mockTikTok(context, items());
  const page = await context.newPage();
  await page.goto('https://www.tiktok.com/@tiktok');
  await expect(page.locator('#grid-3 .tu-badge')).toHaveText('3.0× TB');
  await expect(page.locator('.tu-badge')).toHaveCount(1);
  const opts = await options(context, extensionId);
  const reply = await opts.evaluate(async () => {
    const { chrome } = globalThis as any;
    for (const tab of await chrome.tabs.query({})) {
      try {
        return await chrome.tabs.sendMessage(tab.id, { type: 'page:sort', sort: { key: 'likes', dir: 'desc' } });
      } catch { /* not our page */ }
    }
  });
  expect(reply).toMatchObject({ isProfile: true, profileName: 'tiktok' });
  expect(reply.channel).toHaveLength(4);
  const lefts = await page.evaluate(() => [1, 2, 3, 4].map((n) => document.querySelector(`#grid-${n}`)!.getBoundingClientRect().left));
  expect(lefts).toEqual([...lefts].sort((a, b) => b - a));
});

test('Douyin: comments, keyword filter, search and profile order', async ({ context, extensionId }) => {
  const comment = (text: string) => `<div data-e2e="comment-item"><div class="comment-item-info-wrap"><a>小文</a></div><div class="body">${text}</div></div>`;
  const list = [1, 2, 3].map((n) => awemeItem({ aweme_id: ID(n), statistics: { play_count: 0, digg_count: n } }));
  await context.route(/www\.douyin\.com/, (route) => {
    const url = new URL(route.request().url());
    if (url.pathname.includes('/aweme/')) return route.fulfill({ json: { aweme_list: list } });
    const body = url.pathname.startsWith('/user')
      ? `<div data-e2e="user-post-list"><ul data-e2e="scroll-list" style="width:900px;padding:0">${[1, 2, 3].map((n) => `<li id="l${n}" style="display:inline-block;width:200px"><a href="/video/${ID(n)}">${n}</a></li>`).join('')}</ul></div>
         <script>const x=new XMLHttpRequest();x.open('GET','/aweme/v1/web/aweme/post/');x.send()</script>`
      : `<input data-e2e="searchbar-input"><button data-e2e="searchbar-button">go</button>${comment('好像动画片')}${comment('加微信')}
         <div data-e2e="detail-video-info"><div id="row" style="display:flex"><div style="overflow:hidden;height:20px"><h1 style="display:inline">酸辣番茄鸡</h1></div></div></div>`;
    return route.fulfill({ body: `<!doctype html><meta charset=utf8><style>*{font-family:serif}</style>${body}`, contentType: 'text/html' });
  });
  await context.route(/translate\.googleapis\.com/, (route) => {
    const q = new URLSearchParams(route.request().postData()!).get('q')!;
    return route.fulfill({ json: [[[q === 'món ăn' ? '美食' : 'Như phim hoạt hình', q]]] });
  });
  const opts = await options(context, extensionId);
  await setSettings(opts, { filter: { keywords: ['微信'] } });

  const page = await context.newPage();
  await page.goto('https://www.douyin.com/video/1');
  await expect(page.locator('[data-e2e="comment-item"]').nth(1)).toBeHidden();
  await page.locator('.tu-tr button').first().click();
  await expect(page.locator('.tu-tr-text')).toHaveText('Như phim hoạt hình');
  await expect(page.locator('#row + .tu-tr')).toHaveCount(1);
  await expect.poll(() => fontsUsed(page, '.tu-tr')).toEqual(['Inter']);
  await page.locator('input').fill('món ăn');
  await page.locator('input').press('Enter');
  await page.waitForURL(`**/search/${encodeURIComponent('美食')}`);

  await page.goto('https://www.douyin.com/user/MS4wTEST');
  await expect.poll(async () => opts.evaluate(async () => {
    const { chrome } = globalThis as any;
    for (const tab of await chrome.tabs.query({})) {
      try {
        return (await chrome.tabs.sendMessage(tab.id, { type: 'page:sort', sort: { key: 'likes', dir: 'desc' } })).channel.length;
      } catch { /* not our page */ }
    }
  })).toBe(3);
  await expect.poll(() => page.evaluate(() => [3, 2, 1].map((n) => document.querySelector(`#l${n}`)!.getBoundingClientRect().left))).toEqual([8, 208, 408]);
});

test('extension pages render, hotkeys can be changed', async ({ context, extensionId }) => {
  const page = await options(context, extensionId);
  const errors: string[] = [];
  page.on('pageerror', (e) => errors.push(e.message));
  await page.getByRole('button', { name: 'Đổi phím tắt: Chế độ sạch' }).click();
  await page.keyboard.press('Shift+A');
  await expect(page.getByText('đang dùng cho')).toBeVisible();
  await page.keyboard.press('Alt+X');
  await expect(page.getByRole('button', { name: 'Đổi phím tắt: Chế độ sạch' })).toHaveText('Alt + X');
  await page.goto(`chrome-extension://${extensionId}/popup.html`);
  await expect(page.getByText('Mở TikTok hoặc Douyin để sử dụng')).toBeVisible();
  await page.getByText('Tự chuyển video khi xem hết').click();
  await expect(page.getByRole('switch', { name: 'Tự chuyển video khi xem hết' })).toBeChecked();
  expect(await fontsUsed(page, 'main')).toEqual(['Inter']);
  expect(errors).toEqual([]);
});

test('popup: master switch, toolbar toggle and video actions', async ({ context, extensionId }) => {
  await mockTikTok(context, items());
  const page = await context.newPage();
  await page.goto('https://www.tiktok.com/foryou');
  await expect(page.locator('.speed')).toBeVisible();
  expect(await page.evaluate(() => (globalThis as any).swipewiseRun)).toBeUndefined();
  const tabId = await context.serviceWorkers()[0]!.evaluate(async () => (await chrome.tabs.query({ url: 'https://www.tiktok.com/*' }))[0]!.id);
  const popup = await context.newPage();
  await popup.goto(`chrome-extension://${extensionId}/popup.html?tab=${tabId}`);
  await expect(popup.getByText(/Đang chạy trên TikTok/)).toBeVisible();
  await expect(popup.getByRole('switch', { name: 'Cuộn chuột chỉnh âm lượng' })).not.toBeChecked();

  await popup.getByRole('button', { name: 'Chế độ sạch' }).click();
  await expect(page.locator('.overlay').first()).toHaveCSS('opacity', '0');
  await expect(popup.getByRole('button', { name: 'Chế độ sạch' })).toHaveAttribute('aria-pressed', 'true');

  await popup.getByRole('button', { name: 'Tải xuống' }).click();
  const [file] = await Promise.all([page.waitForEvent('download'), popup.getByRole('button', { name: /Video không watermark/ }).click()]);
  expect(file.suggestedFilename()).toBe(`tiktok_2026-12-22_${ID(1)}.mp4`);

  await popup.getByRole('button', { name: 'Lưu', exact: true }).click();
  await popup.getByLabel('Nhãn').fill('mẹo');
  await popup.getByRole('button', { name: 'Lưu vào thư viện' }).click();
  await expect(page.locator('.toast')).toHaveText('Đã lưu vào thư viện');
  await expect(popup.getByRole('button', { name: 'Đã lưu' })).toHaveAttribute('aria-pressed', 'true');

  await popup.getByText('Hiện thanh công cụ trên trang').click();
  await expect(page.locator('.speed')).toBeHidden();
  await popup.getByText('Hiện thanh công cụ trên trang').click();
  await expect(page.locator('.speed')).toBeVisible();

  await page.keyboard.press('Shift+Period');
  await expect.poll(() => page.evaluate(() => document.querySelector('video')!.playbackRate)).toBe(1.25);
  await popup.getByRole('switch', { name: 'Bật Swipewise' }).dispatchEvent('click');
  await expect(popup.getByText('Swipewise đang tắt')).toBeVisible();
  await expect(page.locator('.speed')).toBeHidden();
  await expect(page.locator('.overlay').first()).toHaveCSS('opacity', '1');
  await expect.poll(() => page.evaluate(() => document.querySelector('video')!.playbackRate)).toBe(1);
  await page.keyboard.press('Shift+Period');
  await page.waitForTimeout(300);
  expect(await page.evaluate(() => document.querySelector('video')!.playbackRate)).toBe(1);
  expect(await page.evaluate(() => (window as any).seen)).toContain('>');
  await popup.getByRole('button', { name: 'Bật lại' }).click();
  await expect(page.locator('.speed')).toBeVisible();
  await expect.poll(() => page.evaluate(() => document.querySelector('video')!.playbackRate)).toBe(1.25);
  // A silent WAV has no picture, so the first video gets a drawn one for Picture-in-Picture.
  await page.evaluate(async () => {
    const canvas = Object.assign(document.createElement('canvas'), { width: 64, height: 64 });
    canvas.getContext('2d')!.fillRect(0, 0, 64, 64);
    const video = document.querySelector('video')!;
    video.removeAttribute('src');
    video.srcObject = canvas.captureStream(10);
    await video.play();
  });
  await popup.getByRole('button', { name: 'Cửa sổ nổi' }).click();
  await expect.poll(() => page.evaluate(() => !!document.pictureInPictureElement)).toBe(true);
  await popup.getByRole('button', { name: 'Cửa sổ nổi' }).click();
  await expect.poll(() => page.evaluate(() => !!document.pictureInPictureElement)).toBe(false);
});
