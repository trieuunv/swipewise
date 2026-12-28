// Regenerates public/icons from the drawing below. Run: node scripts/icons.mjs
import { chromium } from '@playwright/test';

const svg = `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 64 64" width="100%" height="100%">
<rect width="64" height="64" rx="14" fill="#0c6b6f"/>
<path d="M22 14.5v23l19-11.500z" fill="#fff"/>
<path d="M12 50V44M22 50V46M32 50V44M42 50V46M52 50V44" stroke="#fff" stroke-width="3.500" stroke-linecap="round"/></svg>`;
const browser = await chromium.launch();
const page = await browser.newPage();
for (const size of [16, 48, 128]) {
  await page.setViewportSize({ width: size, height: size });
  await page.setContent(`<body style="margin:0;display:flex">${svg}`);
  await page.screenshot({ path: `public/icons/${size}.png`, omitBackground: true });
}
await browser.close();
