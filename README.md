# Swipewise

A browser extension that adds playback controls, translation, feed filtering, media downloads and creator analytics to **TikTok** and **Douyin** on the web.

Built with TypeScript on Manifest V3. Works in Chrome, Edge, Brave and other Chromium browsers from version 116. The interface is in Vietnamese.

<p>
  <img src="docs/screenshots/popup.png" width="260" alt="Popup with the speed ruler and quick toggles">
  <img src="docs/screenshots/panel.png" width="260" alt="Side panel with channel statistics, light theme">
  <img src="docs/screenshots/panel-dark.png" width="260" alt="Side panel with channel statistics, dark theme">
</p>

The channel in the screenshots is sample data.

## Contents

- [Features](#features)
- [Installation](#installation)
- [Usage](#usage)
- [Settings](#settings)
- [Privacy and permissions](#privacy-and-permissions)
- [Development](#development)
- [Project status](#project-status)
- [Known limitations](#known-limitations)
- [Troubleshooting](#troubleshooting)
- [Disclaimer](#disclaimer)

## Features

### Player

- **Background play.** Videos keep playing when you switch tabs.
- **Speed control.** 0.5× to 3×, from the toolbar, the popup or the keyboard. The speed carries over to the next video.
- **Auto-advance.** Moves to the next video when the current one ends.
- **Picture-in-Picture.** Pops the video out into a floating window.
- **Volume wheel.** Off by default. Scroll over the video to change the volume. You can require Alt or Shift, so that plain scrolling still changes videos.
- **Clean mode.** Hides captions, buttons and other overlays.

### Translation

- Translates Chinese, Japanese and Korean captions and comments into Vietnamese, one at a time or automatically.
- Translates Vietnamese search queries into Simplified Chinese before they reach Douyin search.

### Filtering and library

- Skips ads, livestreams and videos with a shopping cart.
- Skips videos and hides comments that contain your blocked keywords.
- Each item is skipped only once, so you can scroll back to it.
- Saves videos to a local library with a timestamp, tags and a note. The library can be searched, filtered by tag, exported and imported.

### Downloads

- Video from the site's watermark-free source.
- Image carousels and Live Photos, packed into one ZIP file.
- The separate audio track and the original cover image.
- File names from a template: `{author}`, `{date}`, `{id}`, `{caption}`.

### Creator analytics

- Average, median and a distribution chart for a channel.
- Highlights videos that reach a chosen multiple of the channel average, both in the side panel and on the profile page.
- Sorts a profile page by views, likes, comments or date.
- Exports the collected videos to CSV or JSON.

## Installation

Swipewise is not on the Chrome Web Store. Build it from source with [Node.js](https://nodejs.org) 22.12 or newer:

```bash
git clone https://github.com/trieuunv/swipewise.git
cd swipewise
npm install
npm run build
```

Then load it into the browser:

1. Open `chrome://extensions`, or `edge://extensions` in Edge.
2. Turn on **Developer mode**.
3. Click **Load unpacked** and choose the `dist` folder.
4. Reload any TikTok or Douyin tab that was already open.

To update, run `git pull`, `npm install` and `npm run build`, then click the reload button on the extension's card. Keep the folder in the same place: the browser treats a moved folder as a new extension with empty settings and an empty library.

## Usage

| Where | What it does |
| --- | --- |
| **Toolbar on the page** | Appears when a video is open. Drag it by the handle on its left edge. Show or hide it from the popup. |
| **Popup** | A master switch that turns Swipewise off on every page, buttons for the video in view (Picture-in-Picture, clean mode, save, download), speed, and the most used toggles. |
| **Side panel** | Channel analytics and your library. Open it from the popup or the toolbar. |
| **Settings page** | Everything else. Open it with the gear icon. |

### Keyboard shortcuts

| Keys | Action |
| --- | --- |
| <kbd>Shift</kbd> + <kbd>.</kbd> | Speed up by 0.25× |
| <kbd>Shift</kbd> + <kbd>,</kbd> | Slow down by 0.25× |
| <kbd>Shift</kbd> + <kbd>/</kbd> | Back to 1× |
| <kbd>Shift</kbd> + <kbd>A</kbd> | Toggle auto-advance |
| <kbd>Shift</kbd> + <kbd>P</kbd> | Picture-in-Picture |
| <kbd>Shift</kbd> + <kbd>C</kbd> | Clean mode |
| <kbd>Shift</kbd> + <kbd>T</kbd> | Toggle automatic translation |
| <kbd>Shift</kbd> + <kbd>B</kbd> | Save to the library |
| <kbd>Shift</kbd> + <kbd>D</kbd> | Download the video |

All shortcuts can be changed or removed on the settings page.

### Analysing a channel

1. Open a creator's profile and then the side panel.
2. Click **Đọc toàn bộ kênh** (read the whole channel). The page scrolls until the site has loaded every video.
3. Sort the table, tick **Chỉ video nổi bật** (outliers only), or click **Sắp xếp trên trang** to reorder the profile page itself.
4. Export the result with **Xuất CSV** or **Xuất JSON**.

## Settings

<img src="docs/screenshots/options.png" width="640" alt="Settings page">

| Setting | Default |
| --- | --- |
| Background play | On |
| Auto-advance | Off |
| Volume wheel | Off. When on: no modifier key, 5% per step |
| Translate buttons under captions and comments | On |
| Automatic translation | Off |
| Search query translation on Douyin | On |
| Skip ads, skip livestreams | On |
| Skip videos with a shopping cart | Off |
| Prefer H.264 | On. Turn it off to get the highest resolution, which may be H.265. |
| Pack image sets into a ZIP | On |
| File name template | `{author}_{date}_{id}` |
| Outlier threshold | 2× the channel average |

## Privacy and permissions

Swipewise has no server, no account and no tracking. Settings and the library stay in the browser's local storage.

Text you translate is sent to Google Translate. That covers captions, comments and search queries. With automatic translation on, every caption and comment that needs translating is sent as it loads.

| Permission | Why it is needed |
| --- | --- |
| `storage` | Settings and library |
| `downloads` | Fallback when the page cannot fetch a file itself |
| `sidePanel` | Analytics and library panel |
| `scripting` | Runs the popup's video buttons in the open TikTok or Douyin tab, so Picture-in-Picture counts as your click |
| Access to `www.tiktok.com` and `www.douyin.com` | Toolbar, filters and reading video data |
| Access to `translate.googleapis.com` | Translation |

## Development

| Command | Purpose |
| --- | --- |
| `npm run dev` | Rebuild on change. Reload the extension in the browser afterwards. |
| `npm run build` | Type-check and build into `dist` |
| `npm run typecheck` | Type-check only |
| `npm test` | Unit tests (Vitest) |
| `npm run test:e2e` | Build, load the extension into Chromium and test it on mocked pages (Playwright) |

Run `npx playwright install chromium` once before the end-to-end tests.

### Architecture

```mermaid
flowchart LR
  site[Site scripts] -- fetch and XHR --> injected[injected/main.ts<br>page context]
  injected -- copy of responses --> content[content/<br>isolated context]
  content <-- messages --> background[background/<br>service worker]
  content <-- messages --> ui[ui/<br>popup, side panel, settings]
  background --> google[Google Translate]
  content <--> storage[(chrome.storage.local)]
  ui <--> storage
```

| Path | Role |
| --- | --- |
| `src/injected` | Runs in the page's own context. Hides tab switches from the site and copies its API responses. |
| `src/content` | Toolbar, player, translation, filtering, downloads and profile page |
| `src/content/site.ts` | Most of the selectors for both sites, and the logic that finds the current video |
| `src/background` | Translation requests, fallback downloads and opening the side panel |
| `src/shared` | Browser-independent logic, most of it unit tested |
| `src/shared/extract.ts` | Turns both sites' responses into one video format |
| `src/ui` | Popup, side panel and settings page (React, Tailwind CSS) |
| `scripts/build.mjs` | Builds the pages as modules and each script as a single file |

When a site changes its layout, check `src/content/site.ts` first. When it changes its API, check `src/shared/extract.ts`.

Data copied from the page is treated as untrusted: media links must point to a known TikTok or Douyin host, and its text is never inserted as HTML.

The original [feature specification](douyin_tiktok_all_in_one_extension_specification.md) is included in the repository.

## Project status

Version 1.0.0. These parts have been checked on the live sites:

- **TikTok:** speed, volume wheel, Picture-in-Picture, clean mode, auto-advance, and video, audio and cover downloads
- **Douyin:** video download, caption and comment translation

These parts have not been confirmed on the live sites yet:

- **Tested on mocked pages only:** profile sorting, outlier badges, ad skipping, keyword filtering and Douyin search translation
- **Not tested end to end:** livestream and shopping-cart skipping, TikTok comment translation, the Douyin recommendation feed, reading a whole channel, and image set and Live Photo downloads

Bug reports for these are especially useful.

## Known limitations

- Douyin does not publish view counts on the web, so its channels are measured by likes.
- Auto-advance needs a visible tab. In a hidden tab the current video keeps playing, but the browser does not scroll to the next one.
- Translation uses an unofficial public Google endpoint, which may limit heavy use.
- Only videos the site has loaded can be analysed. Douyin asks you to log in to see more than the first page of a profile.
- Both sites use undocumented APIs that can change at any time.

## Troubleshooting

| Problem | Try this |
| --- | --- |
| The toolbar does not appear | Reload the tab. Check that Swipewise is switched on and that **Show the toolbar on the page** is on in the popup. |
| "Chưa có dữ liệu của video này" (no data for this video) | Reload the page so the extension can read the video data from the start. |
| The side panel shows no videos | Reload the profile page, then scroll down a little. |
| Scrolling changes the volume instead of the video | Set a modifier key for the volume wheel, or turn the wheel off. |
| Translation reports a usage limit | Wait a few minutes and turn off automatic translation. |

## Disclaimer

Swipewise is an independent project. It is not affiliated with, endorsed by or sponsored by TikTok, Douyin or ByteDance. All trademarks belong to their owners.

Download only content you have the right to use, and follow copyright law and each site's terms of service.

The bundled [Inter](https://rsms.me/inter/) typeface is licensed under the [SIL Open Font License 1.1](public/fonts/OFL.txt).
