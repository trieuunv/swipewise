# Douyin & TikTok All-in-One Browser Extension — Feature Specification

## 1. Overview
A comprehensive **Manifest V3** browser extension designed to enhance the web viewing, translation, media downloading, and analytics experience on both **Douyin** and **TikTok**. Built with **TypeScript** (and optionally React + Vite for the Popup/Side Panel UI).

---

## 2. Feature Matrix by Module

| Module | Detailed Features | Platforms | Tier |
| :--- | :--- | :--- | :--- |
| **1. Enhanced Video Player** | • **Anti-Pause (Background Play):** Intercepts `visibilitychange` events to prevent videos from pausing when switching tabs<br>• **Advanced Speed Controller:** Smooth playback speed adjustment (`0.5x` – `3.0x`) with customizable hotkeys<br>• **Auto-Scroll:** Automatically advances to the next video upon completion, with a quick toggle<br>• **One-Click Picture-in-Picture (PiP):** Pops the video out into a floating window for multitasking<br>• **Volume Wheel Control:** Adjust volume smoothly by scrolling the mouse wheel directly over the video<br>• **Clean Mode:** Hotkey to hide overlays (captions, like/comment/share buttons) for distraction-free viewing | Douyin & TikTok | Tier 1 (Basic) |
| **2. Translation & Search** | • **Comment & Caption Translator:** Inline button to translate Chinese comments and captions into Vietnamese (per comment or entire thread)<br>• **Reverse Keyword Translation:** Automatically translates Vietnamese search queries into Simplified Chinese before submitting to Douyin search | Primarily Douyin | Tier 2 (Intermediate) |
| **3. Feed Filtering & Library** | • **Advanced Bookmarking:** Save videos locally with specific timestamps, personal notes, and custom tags<br>• **Ad & Livestream Auto-Skip:** Detects and automatically scrolls past sponsored content, shopping-cart videos, and livestreams<br>• **Keyword Filter:** Automatically hides videos or comments containing user-defined blocked keywords | Douyin & TikTok | Tier 2 (Intermediate) |
| **4. Media Downloader** | • **No-Watermark Download (1-Click):** Intercepts direct media URLs to download HD videos, Live Photos, and image carousels (sliders) without watermarks<br>• **Audio & Cover Extractor:** Extract and download the standalone audio track or original high-resolution thumbnail | Douyin & TikTok | Tier 3 (Advanced) |
| **5. Creator Analytics** | • **Profile Sorter:** Re-order videos on a creator's profile by views, likes, comments, or publish date<br>• **Outlier Video Detector:** Calculates a channel's average view count and highlights viral/outlier videos<br>• **Data Exporter:** Export video metadata (URL, caption, views, likes, date) to **CSV** or **JSON** files | Douyin & TikTok | Tier 3 (Advanced) |

---

## 3. Recommended Tech Stack & Architecture
* **Standard:** Chrome Extension Manifest V3 (compatible with Chrome, Brave, Edge)
* **Language:** TypeScript
* **UI Framework:** React + Vite + Tailwind CSS (for Popup, Options page, and Side Panel)
* **Storage:** `chrome.storage.local` (for settings, bookmarks, keyword filters, and cached stats)
* **Key Browser APIs:**
  * `content_scripts`: DOM manipulation, event interception (`visibilitychange`, wheel, keyboard shortcuts), UI overlays.
  * `background` (Service Worker): Message passing, download orchestration (`chrome.downloads`), translation API requests.
  * `scripting` / Injected Script: Accessing page-level window/fetch responses for clean media URLs and profile metadata.

---

## 4. Phased Implementation Roadmap

### Phase 1 — Core Player (Tier 1)
1. Set up the Manifest V3 + TypeScript project structure.
2. Implement `content_scripts` targeting `tiktok.com` and `douyin.com`.
3. Build **Anti-Pause**, **Speed Controller**, **PiP**, **Auto-Scroll**, **Volume Wheel**, and **Clean Mode**.
4. Persist user toggles and preferences in `chrome.storage.local`.

### Phase 2 — Smart Utilities (Tier 2)
1. Integrate a translation service/API for Douyin comments, captions, and reverse search.
2. Add DOM observers for **Ad/Livestream Auto-Skip** and **Keyword Filtering**.
3. Create a dedicated **Bookmarks Manager** view supporting timestamps, notes, and tags.

### Phase 3 — Network & Analytics (Tier 3)
1. Intercept network responses/media links to enable **No-Watermark Video/Image Downloads**, **Audio Extraction**, and **Cover Downloads**.
2. Collect profile video metadata as pages load to power the **Profile Sorter**.
3. Compute channel averages to flag **Outlier Videos**.
4. Implement one-click **CSV / JSON export** for collected channel or liked-video data.