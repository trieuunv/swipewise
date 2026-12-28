import { useState, type KeyboardEvent, type ReactNode } from 'react';
import { listBookmarks, parseBookmarkFile, saveBookmark } from '../../shared/bookmarks';
import { parseKeywords } from '../../shared/filter';
import { isoDate, speedLabel } from '../../shared/format';
import { ACTIONS, ACTION_LABELS, comboFromEvent, formatCombo, type Action } from '../../shared/hotkeys';
import { DEFAULTS, patchSettings, type Settings } from '../../shared/settings';
import { SpeedRuler, Switch } from '../components/controls';
import { saveFile, useBookmarks, useSettings } from '../hooks';
import { mount } from '../mount';

const SECTIONS = { player: 'Trình phát', hotkeys: 'Phím tắt', translate: 'Dịch', filter: 'Bộ lọc', download: 'Tải xuống', analytics: 'Phân tích', data: 'Dữ liệu' } as const;

function Section({ id, note, children }: { id: keyof typeof SECTIONS; note?: string; children: ReactNode }) {
  return (
    <section id={id} className="scroll-mt-6 border-t border-line py-6 first:border-0 first:pt-0">
      <h2 className="text-lg font-semibold">{SECTIONS[id]}</h2>
      {note && <p className="mt-0.5 max-w-[68ch] text-muted">{note}</p>}
      <div className="mt-2">{children}</div>
    </section>
  );
}

function Row({ label, detail, children }: { label: string; detail?: string; children: ReactNode }) {
  return (
    <label className="flex items-center gap-4 py-2">
      <span className="flex-1">
        <span className="block font-medium">{label}</span>
        {detail && <span className="block text-xs text-muted">{detail}</span>}
      </span>
      {children}
    </label>
  );
}

function Hotkeys({ hotkeys }: { hotkeys: Settings['hotkeys'] }) {
  const [recording, setRecording] = useState<Action | null>(null);
  const [message, setMessage] = useState('');

  const onKeyDown = (event: KeyboardEvent) => {
    if (!recording || event.key === 'Tab') return;
    event.preventDefault();
    if (event.key === 'Escape') return setRecording(null);
    const combo = event.key === 'Backspace' ? '' : comboFromEvent(event.nativeEvent);
    if (combo === null) return;
    const taken = ACTIONS.find((a) => a !== recording && combo && hotkeys[a] === combo);
    if (taken) return setMessage(`${formatCombo(combo)} đang dùng cho “${ACTION_LABELS[taken]}”. Chọn tổ hợp khác.`);
    void patchSettings('hotkeys', { [recording]: combo });
    setMessage('');
    setRecording(null);
  };

  return (
    <>
      <div className="grid gap-x-10 sm:grid-cols-2">
        {ACTIONS.map((action) => (
          <div key={action} className="flex items-center justify-between gap-3 py-1.5">
            <span className="font-medium">{ACTION_LABELS[action]}</span>
            <button
              className={`btn min-w-28 ${recording === action ? 'border-accent text-accent' : ''}`}
              aria-label={`Đổi phím tắt: ${ACTION_LABELS[action]}`}
              onClick={() => { setRecording(action); setMessage(''); }}
              onKeyDown={onKeyDown} onBlur={() => setRecording(null)}
            >
              {recording === action ? 'Nhấn phím…' : formatCombo(hotkeys[action])}
            </button>
          </div>
        ))}
      </div>
      <p className="mt-2 min-h-5 text-bad" role="status">{message}</p>
      <button className="btn" onClick={() => void patchSettings('hotkeys', DEFAULTS.hotkeys)}>Khôi phục phím mặc định</button>
    </>
  );
}

function Keywords({ keywords }: { keywords: string[] }) {
  const [draft, setDraft] = useState(keywords.join('\n'));
  const dirty = parseKeywords(draft).join('\n') !== keywords.join('\n');
  return (
    <div className="py-2">
      <label className="font-medium" htmlFor="keywords">Từ khóa chặn</label>
      <p className="text-xs text-muted">Mỗi dòng một từ. Video và bình luận chứa từ này sẽ bị ẩn hoặc bỏ qua.</p>
      <textarea id="keywords" rows={5} className="field mt-2 w-full" value={draft} onChange={(e) => setDraft(e.target.value)} />
      <button className="btn btn-primary mt-1" disabled={!dirty} onClick={() => void patchSettings('filter', { keywords: parseKeywords(draft) })}>
        {dirty ? 'Lưu từ khóa' : `Đã lưu ${keywords.length} từ khóa`}
      </button>
    </div>
  );
}

function FilenameField({ value }: { value: string }) {
  const [draft, setDraft] = useState(value);
  return (
    <input
      className="field w-64" value={draft} onChange={(e) => setDraft(e.target.value)}
      onBlur={() => { const filename = draft.trim() || DEFAULTS.download.filename; setDraft(filename); void patchSettings('download', { filename }); }}
    />
  );
}

function Data() {
  const bookmarks = useBookmarks();
  const [message, setMessage] = useState('');
  const importFile = async (file: File | undefined) => {
    if (!file) return;
    try {
      const imported = parseBookmarkFile(await file.text());
      await Promise.all(imported.map(saveBookmark));
      setMessage(imported.length ? `Đã nhập ${imported.length} mục.` : 'Tệp không có mục nào hợp lệ.');
    } catch {
      setMessage('Không đọc được tệp. Chọn tệp JSON đã xuất từ tiện ích này.');
    }
  };
  const exportFile = async () => saveFile(JSON.stringify(await listBookmarks(), null, 2), `thu-vien_${isoDate(Date.now() / 1000)}.json`, 'application/json');
  return (
    <>
      <div className="flex flex-wrap gap-2 pt-2">
        <button className="btn" disabled={!bookmarks?.length} onClick={() => void exportFile()}>Xuất thư viện ({bookmarks?.length ?? 0} mục)</button>
        <label className="btn cursor-pointer focus-within:outline-2 focus-within:outline-accent">
          Nhập thư viện
          <input type="file" accept="application/json" className="sr-only" onChange={(e) => { void importFile(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
      </div>
      <p className="mt-2 min-h-5" role="status">{message}</p>
    </>
  );
}

function Options() {
  const s = useSettings();
  if (!s) return null;
  const { player, translate, filter, download, analytics } = s;
  return (
    <div className="mx-auto flex max-w-4xl gap-12 px-6 py-10">
      <nav className="sticky top-10 hidden w-40 shrink-0 self-start md:block" aria-label="Mục cài đặt">
        <p className="mb-3 text-base font-semibold">Cài đặt</p>
        {Object.entries(SECTIONS).map(([id, label]) => <a key={id} href={`#${id}`} className="block py-1 text-muted hover:text-ink">{label}</a>)}
      </nav>
      <main className="min-w-0 flex-1">
        <Section id="player">
          <div className="py-2">
            <div className="mb-1.5 flex items-baseline justify-between"><span className="font-medium">Tốc độ phát</span><span className="font-semibold">{speedLabel(player.speed)}</span></div>
            <SpeedRuler value={player.speed} onChange={(speed) => void patchSettings('player', { speed })} />
          </div>
          <Switch label="Phát tiếp khi đổi tab" detail="Trang sẽ không biết bạn đã chuyển sang tab khác." checked={player.antiPause} onChange={(antiPause) => void patchSettings('player', { antiPause })} />
          <Switch label="Tự chuyển video khi xem hết" checked={player.autoScroll} onChange={(autoScroll) => void patchSettings('player', { autoScroll })} />
          <Switch label="Hiện thanh công cụ trên trang" detail="Phím tắt vẫn hoạt động khi ẩn thanh này." checked={player.showDock} onChange={(showDock) => void patchSettings('player', { showDock })} />
          <Switch label="Cuộn chuột trên video để chỉnh âm lượng" checked={player.volumeWheel} onChange={(volumeWheel) => void patchSettings('player', { volumeWheel })} />
          {player.volumeWheel && (
            <>
              <Row label="Phím giữ khi cuộn" detail="Chọn một phím nếu bạn vẫn muốn cuộn chuột trên video để chuyển video.">
                <select className="field" value={player.wheelModifier} onChange={(e) => void patchSettings('player', { wheelModifier: e.target.value as Settings['player']['wheelModifier'] })}>
                  <option value="none">Không cần</option><option value="alt">Alt</option><option value="shift">Shift</option>
                </select>
              </Row>
              <Row label="Mỗi nấc cuộn">
                <select className="field" value={player.volumeStep} onChange={(e) => void patchSettings('player', { volumeStep: Number(e.target.value) })}>
                  {[2, 5, 10].map((n) => <option key={n} value={n}>{n}%</option>)}
                </select>
              </Row>
            </>
          )}
        </Section>

        <Section id="hotkeys" note="Bấm vào một ô rồi nhấn tổ hợp mới. Backspace để bỏ phím tắt, Esc để hủy.">
          <Hotkeys hotkeys={s.hotkeys} />
        </Section>

        <Section id="translate" note="Nội dung cần dịch được gửi tới Google Dịch. Tiện ích không gửi gì khác ra ngoài.">
          <Switch label="Hiện nút Dịch dưới mô tả và bình luận" detail="Áp dụng cho chữ Trung, Nhật và Hàn." checked={translate.inline} onChange={(inline) => void patchSettings('translate', { inline })} />
          <Switch label="Tự dịch mọi bình luận đã tải" checked={translate.auto} onChange={(auto) => void patchSettings('translate', { auto })} />
          <Switch label="Dịch từ khóa tìm kiếm trên Douyin" detail="Gõ tiếng Việt, Douyin nhận tiếng Trung giản thể." checked={translate.search} onChange={(search) => void patchSettings('translate', { search })} />
        </Section>

        <Section id="filter">
          <Switch label="Bỏ qua quảng cáo" checked={filter.ads} onChange={(ads) => void patchSettings('filter', { ads })} />
          <Switch label="Bỏ qua livestream" checked={filter.live} onChange={(live) => void patchSettings('filter', { live })} />
          <Switch label="Bỏ qua video gắn giỏ hàng" checked={filter.shop} onChange={(shop) => void patchSettings('filter', { shop })} />
          <Keywords keywords={filter.keywords} />
        </Section>

        <Section id="download" note="Chỉ tải nội dung bạn có quyền sử dụng.">
          <Switch label="Ưu tiên H.264" detail="Mở được trên mọi thiết bị. Tắt đi để lấy độ phân giải cao nhất, có thể là H.265." checked={download.preferH264} onChange={(preferH264) => void patchSettings('download', { preferH264 })} />
          <Switch label="Gộp bộ ảnh thành tệp ZIP" checked={download.zip} onChange={(zip) => void patchSettings('download', { zip })} />
          <Row label="Tên tệp" detail="Dùng được {author}, {date}, {id}, {caption}."><FilenameField value={download.filename} /></Row>
        </Section>

        <Section id="analytics">
          <Row label="Ngưỡng video nổi bật" detail="So với trung bình của kênh.">
            <select className="field" value={analytics.multiplier} onChange={(e) => void patchSettings('analytics', { multiplier: Number(e.target.value) })}>
              {[1.5, 2, 3, 5, 10].map((n) => <option key={n} value={n}>{n}×</option>)}
            </select>
          </Row>
          <Switch label="Gắn nhãn video nổi bật trên trang kênh" checked={analytics.badges} onChange={(badges) => void patchSettings('analytics', { badges })} />
        </Section>

        <Section id="data" note="Cài đặt và thư viện chỉ lưu trên trình duyệt này."><Data /></Section>
      </main>
    </div>
  );
}

mount(<Options />);
