import { PanelRightOpen, Settings as SettingsIcon } from 'lucide-react';
import { formatCombo } from '../../shared/hotkeys';
import { patchSettings } from '../../shared/settings';
import { speedLabel } from '../../shared/format';
import { SpeedRuler, Switch } from '../components/controls';
import { usePage, useSettings } from '../hooks';
import { mount } from '../mount';

function Popup() {
  const settings = useSettings();
  const { page } = usePage(2000);
  if (!settings) return <div className="h-96 w-[340px]" />;
  const { player, filter, translate, hotkeys } = settings;

  const openPanel = async () => {
    const window = await chrome.windows.getCurrent();
    await chrome.sidePanel.open({ windowId: window.id! });
    self.close();
  };

  return (
    <main className="w-[340px]">
      <header className="flex items-center gap-2 border-b border-line bg-surface py-2.5 pr-2 pl-4">
        <div className="min-w-0 flex-1">
          <h1 className="text-base font-semibold">Swipewise</h1>
          <p className="text-xs text-muted">
            {page === undefined ? 'Đang kiểm tra tab…'
              : page ? `Đang chạy trên ${page.platform === 'tiktok' ? 'TikTok' : 'Douyin'}, đã đọc ${page.all.length} video`
              : 'Mở TikTok hoặc Douyin để sử dụng'}
          </p>
        </div>
        <button className="icon-btn" title="Cài đặt" aria-label="Cài đặt" onClick={() => chrome.runtime.openOptionsPage()}>
          <SettingsIcon size={16} />
        </button>
      </header>

      <section className="border-b border-line px-4 pt-3 pb-2.5">
        <div className="mb-1.5 flex items-baseline justify-between">
          <h2 className="font-medium">Tốc độ phát</h2>
          <button className="text-lg font-semibold" title="Về 1×" onClick={() => void patchSettings('player', { speed: 1 })}>
            {speedLabel(player.speed)}
          </button>
        </div>
        <SpeedRuler value={player.speed} onChange={(speed) => void patchSettings('player', { speed })} />
      </section>

      <section className="border-b border-line px-4 py-1">
        <Switch label="Tự chuyển video khi xem hết" hint={formatCombo(hotkeys.autoScroll)} checked={player.autoScroll} onChange={(autoScroll) => void patchSettings('player', { autoScroll })} />
        <Switch label="Phát tiếp khi đổi tab" checked={player.antiPause} onChange={(antiPause) => void patchSettings('player', { antiPause })} />
        <Switch label="Cuộn chuột chỉnh âm lượng" checked={player.volumeWheel} onChange={(volumeWheel) => void patchSettings('player', { volumeWheel })} />
        <Switch label="Tự dịch sang tiếng Việt" hint={formatCombo(hotkeys.translate)} checked={translate.auto} onChange={(auto) => void patchSettings('translate', { auto })} />
      </section>

      <section className="px-4 py-1">
        <Switch label="Bỏ qua quảng cáo" checked={filter.ads} onChange={(ads) => void patchSettings('filter', { ads })} />
        <Switch label="Bỏ qua livestream" checked={filter.live} onChange={(live) => void patchSettings('filter', { live })} />
        <Switch label="Bỏ qua video gắn giỏ hàng" checked={filter.shop} onChange={(shop) => void patchSettings('filter', { shop })} />
      </section>

      <footer className="border-t border-line bg-surface p-3">
        <button className="btn w-full" onClick={() => void openPanel()}>
          <PanelRightOpen size={16} /> Mở thư viện và phân tích
        </button>
      </footer>
    </main>
  );
}

mount(<Popup />);
