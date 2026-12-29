import { Bookmark, Download, EyeOff, PanelRightOpen, PictureInPicture2, Settings as SettingsIcon, type LucideIcon } from 'lucide-react';
import { useState, type ReactNode } from 'react';
import { clock, speedLabel } from '../../shared/format';
import { formatCombo } from '../../shared/hotkeys';
import { patchSettings, type Settings } from '../../shared/settings';
import type { NowState, PageAction } from '../../shared/types';
import { SpeedRuler, Switch } from '../components/controls';
import { targetTab, useBookmarks, usePage, useSettings } from '../hooks';
import { mount } from '../mount';

/** Runs an action in the tab. chrome.scripting carries this click's user activation, which Picture-in-Picture needs. */
async function run(request: PageAction) {
  const tabId = await targetTab();
  if (tabId === undefined) return;
  await chrome.scripting.executeScript({
    target: { tabId },
    func: (r: PageAction) => (globalThis as { swipewiseRun?: (r: PageAction) => void }).swipewiseRun?.(r),
    args: [request],
  });
}

function Tool({ icon: Icon, label, hint, pressed, expanded, disabled, onClick }: {
  icon: LucideIcon; label: string; hint?: string | undefined; pressed?: boolean; expanded?: boolean; disabled?: boolean; onClick: () => void;
}) {
  return (
    <button
      type="button" title={hint ? `${label} (${hint})` : label} aria-pressed={pressed} aria-expanded={expanded} disabled={disabled} onClick={onClick}
      className="flex h-[58px] flex-col items-center justify-center gap-1 rounded-md border border-line bg-surface text-xs text-muted enabled:hover:bg-raise enabled:hover:text-ink aria-pressed:border-accent aria-pressed:text-accent aria-expanded:bg-raise aria-expanded:text-ink"
    >
      <Icon size={18} strokeWidth={1.75} aria-hidden />
      {label}
    </button>
  );
}

function BookmarkForm({ now, onDone }: { now: NowState; onDone: () => void }) {
  const [keepTime, setKeepTime] = useState(now.time > 1);
  const [tags, setTags] = useState('');
  const [note, setNote] = useState('');
  const save = () => void run({ action: 'bookmark', keepTime, tags, note }).then(onDone);
  return (
    <form className="mt-2.5 space-y-2 rounded-md border border-line bg-surface p-3" onSubmit={(e) => { e.preventDefault(); save(); }}>
      {now.video && (
        <label className="flex items-center gap-2">
          <input type="checkbox" className="size-3.5 accent-(--accent)" checked={keepTime} onChange={(e) => setKeepTime(e.target.checked)} />
          Lưu mốc {clock(now.time)}
        </label>
      )}
      <input className="field w-full" aria-label="Nhãn" placeholder="Nhãn, cách nhau bằng dấu phẩy" value={tags} onChange={(e) => setTags(e.target.value)} autoFocus />
      <textarea className="field w-full resize-none" rows={2} aria-label="Ghi chú" placeholder="Ghi chú" value={note} onChange={(e) => setNote(e.target.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && e.ctrlKey) save(); }} />
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onDone}>Hủy</button>
        <button type="submit" className="btn btn-primary">Lưu vào thư viện</button>
      </div>
    </form>
  );
}

function DownloadList({ now, onDone }: { now: NowState; onDone: () => void }) {
  const row = (label: string, detail: string, ok: boolean, kind: 'media' | 'audio' | 'cover') => (
    <button type="button" disabled={!ok} className="flex w-full items-center justify-between gap-3 rounded-sm px-2 py-1.5 text-left enabled:hover:bg-raise"
      onClick={() => void run({ action: 'download', kind }).then(onDone)}>
      {label}<span className="text-muted">{detail}</span>
    </button>
  );
  return (
    <div className="mt-2.5 rounded-md border border-line bg-surface p-1" role="group" aria-label="Tải xuống">
      {row(now.media?.label ?? 'Video không watermark', now.media?.detail ?? '', !!now.media, 'media')}
      {row('Âm thanh', '', now.audio, 'audio')}
      {row('Ảnh bìa gốc', '', now.cover, 'cover')}
      {!now.media && <p className="px-2 py-1.5 text-xs text-muted">Chưa có liên kết tải của video này. Tải lại trang rồi thử lại.</p>}
    </div>
  );
}

function VideoTools({ now, hotkeys, reload }: { now: NowState; hotkeys: Settings['hotkeys']; reload: () => void }) {
  const [open, setOpen] = useState<'' | 'bookmark' | 'download'>('');
  const bookmarks = useBookmarks();
  const saved = !!now.id && !!bookmarks?.some((b) => b.videoId === now.id);
  const toggle = (name: typeof open) => setOpen(open === name ? '' : name);
  const done = () => { setOpen(''); reload(); };
  if (!now.id && !now.video) {
    return <p className="border-b border-line px-4 py-3 text-muted">Mở một video để dùng cửa sổ nổi, chế độ sạch, lưu và tải xuống.</p>;
  }
  return (
    <section className="border-b border-line bg-bg px-4 py-3" aria-label="Video đang mở">
      <div className="grid grid-cols-4 gap-1.5">
        <Tool icon={PictureInPicture2} label="Cửa sổ nổi" hint={formatCombo(hotkeys.pip)} disabled={!now.video} onClick={() => void run({ action: 'pip' })} />
        <Tool icon={EyeOff} label="Chế độ sạch" hint={formatCombo(hotkeys.clean)} pressed={now.clean} disabled={!now.video} onClick={() => void run({ action: 'clean' }).then(reload)} />
        <Tool icon={Bookmark} label={saved ? 'Đã lưu' : 'Lưu'} hint={formatCombo(hotkeys.bookmark)} pressed={saved} expanded={open === 'bookmark'} onClick={() => toggle('bookmark')} />
        <Tool icon={Download} label="Tải xuống" hint={formatCombo(hotkeys.download)} expanded={open === 'download'} onClick={() => toggle('download')} />
      </div>
      {open === 'bookmark' && <BookmarkForm now={now} onDone={done} />}
      {open === 'download' && <DownloadList now={now} onDone={done} />}
    </section>
  );
}

function Group({ children, last }: { children: ReactNode; last?: boolean }) {
  return <section className={`px-4 py-1 ${last ? '' : 'border-b border-line'}`}>{children}</section>;
}

function Popup() {
  const settings = useSettings();
  const { page, reload } = usePage(1500);
  if (!settings) return <div className="h-96 w-[340px]" />;
  const { general, player, filter, translate, hotkeys } = settings;
  const on = general.enabled;

  const openPanel = async () => {
    const window = await chrome.windows.getCurrent();
    await chrome.sidePanel.open({ windowId: window.id! });
    self.close();
  };

  return (
    <main className="w-[340px]">
      <header className="flex items-center gap-3 border-b border-line bg-surface py-2.5 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold">Swipewise</h1>
          <p className="truncate text-xs text-muted">
            {!on ? 'Đang tắt trên mọi trang'
              : page === undefined ? 'Đang kiểm tra tab…'
              : page ? `Đang chạy trên ${page.platform === 'tiktok' ? 'TikTok' : 'Douyin'}, đã đọc ${page.all.length} video`
              : 'Mở TikTok hoặc Douyin để sử dụng'}
          </p>
        </div>
        <label className="flex cursor-pointer items-center" title={on ? 'Tắt Swipewise' : 'Bật Swipewise'}>
          <input type="checkbox" role="switch" aria-label="Bật Swipewise" className="peer sr-only" checked={on} onChange={(e) => void patchSettings('general', { enabled: e.target.checked })} />
          <span aria-hidden className="relative h-5 w-9 shrink-0 rounded-full bg-muted/50 transition-colors after:absolute after:top-0.5 after:left-0.5 after:size-4 after:rounded-full after:bg-surface after:transition-transform peer-checked:bg-accent peer-checked:after:translate-x-4 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-accent" />
        </label>
        <button className="icon-btn" title="Cài đặt" aria-label="Cài đặt" onClick={() => chrome.runtime.openOptionsPage()}>
          <SettingsIcon size={16} />
        </button>
      </header>

      {!on ? (
        <div className="px-4 py-8">
          <p className="text-base font-semibold">Swipewise đang tắt</p>
          <p className="mt-1 text-muted">TikTok và Douyin chạy như khi chưa cài tiện ích: không đổi tốc độ, không lọc, không dịch, không hiện thanh công cụ. Cài đặt và thư viện vẫn được giữ.</p>
          <button className="btn btn-primary mt-3" onClick={() => void patchSettings('general', { enabled: true })}>Bật lại</button>
        </div>
      ) : (
        <>
          {page && <VideoTools now={page.now} hotkeys={hotkeys} reload={reload} />}

          <section className="border-b border-line px-4 pt-3 pb-2.5">
            <div className="mb-1.5 flex items-baseline justify-between">
              <h2 className="font-medium">Tốc độ phát</h2>
              <button className="text-lg font-semibold" title="Về 1×" onClick={() => void patchSettings('player', { speed: 1 })}>
                {speedLabel(player.speed)}
              </button>
            </div>
            <SpeedRuler value={player.speed} onChange={(speed) => void patchSettings('player', { speed })} />
          </section>

          <Group>
            <Switch label="Tự chuyển video khi xem hết" hint={formatCombo(hotkeys.autoScroll)} checked={player.autoScroll} onChange={(autoScroll) => void patchSettings('player', { autoScroll })} />
            <Switch label="Tự dịch sang tiếng Việt" hint={formatCombo(hotkeys.translate)} checked={translate.auto} onChange={(auto) => void patchSettings('translate', auto ? { auto, inline: true } : { auto })} />
            <Switch label="Phát tiếp khi đổi tab" checked={player.antiPause} onChange={(antiPause) => void patchSettings('player', { antiPause })} />
            <Switch label="Cuộn chuột chỉnh âm lượng" checked={player.volumeWheel} onChange={(volumeWheel) => void patchSettings('player', { volumeWheel })} />
          </Group>

          <Group>
            <Switch label="Bỏ qua quảng cáo" checked={filter.ads} onChange={(ads) => void patchSettings('filter', { ads })} />
            <Switch label="Bỏ qua livestream" checked={filter.live} onChange={(live) => void patchSettings('filter', { live })} />
            <Switch label="Bỏ qua video gắn giỏ hàng" checked={filter.shop} onChange={(shop) => void patchSettings('filter', { shop })} />
          </Group>

          <Group last>
            <Switch label="Hiện thanh công cụ trên trang" detail="Thanh nổi ở góc dưới video, kéo được. Phím tắt vẫn chạy khi ẩn." checked={player.showDock} onChange={(showDock) => void patchSettings('player', { showDock })} />
          </Group>

          <footer className="border-t border-line bg-surface p-3">
            <button className="btn w-full" onClick={() => void openPanel()}>
              <PanelRightOpen size={16} /> Mở thư viện và phân tích
            </button>
          </footer>
        </>
      )}
    </main>
  );
}

mount(<Popup />);
