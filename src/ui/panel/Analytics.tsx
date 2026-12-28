import { ArrowDown, ArrowUp, FileJson, FileSpreadsheet } from 'lucide-react';
import { useMemo, useState } from 'react';
import { analyse, sortVideos, toCsv, toJson } from '../../shared/analytics';
import { compactNumber, isoDate, safeFilename } from '../../shared/format';
import type { SortKey, SortState } from '../../shared/types';
import { Empty } from '../components/controls';
import { saveFile, usePage, useSettings } from '../hooks';
import { Spread } from './Spread';

const SCOPES = { channel: 'Kênh này', liked: 'Đã thích', all: 'Tất cả đã đọc' } as const;
type Scope = keyof typeof SCOPES;
const COLUMNS: [SortKey, string][] = [['views', 'Xem'], ['likes', 'Thích'], ['comments', 'BL'], ['date', 'Ngày']];

export function Analytics() {
  const settings = useSettings();
  const { page, send } = usePage(1500);
  const [picked, setPicked] = useState<Scope | null>(null);
  const [sort, setSort] = useState<SortState>({ key: 'date', dir: 'desc' });
  const [hotOnly, setHotOnly] = useState(false);

  const scope: Scope = picked ?? (page?.isProfile ? 'channel' : 'all');
  const videos = page?.[scope] ?? [];
  const multiplier = settings?.analytics.multiplier ?? 2;
  const stats = useMemo(() => analyse(videos, multiplier), [videos, multiplier]);
  const rows = useMemo(
    () => sortVideos(hotOnly ? videos.filter((v) => stats.outliers.has(v.id)) : videos, sort),
    [videos, sort, hotOnly, stats],
  );

  if (page === undefined || !settings) return null;
  if (!page) {
    return <Empty title="Tab này không phải TikTok hay Douyin">Mở một kênh trên TikTok hoặc Douyin. Nếu trang đã mở trước khi cài tiện ích, hãy tải lại trang.</Empty>;
  }

  const changeSort = (key: SortKey) => {
    const next: SortState = { key, dir: sort.key === key && sort.dir === 'desc' ? 'asc' : 'desc' };
    setSort(next);
    if (page.sort) void send({ type: 'page:sort', sort: next });
  };
  const exportAs = (format: 'csv' | 'json') => {
    const name = safeFilename(`${scope === 'channel' ? page.profileName || 'kenh' : scope}_${isoDate(Date.now() / 1000)}`);
    saveFile(format === 'csv' ? toCsv(rows) : toJson(rows), `${name}.${format}`, format === 'csv' ? 'text/csv' : 'application/json');
  };
  const metricName = stats.metric === 'views' ? 'lượt xem' : 'lượt thích';

  return (
    <>
      <section className="border-b border-line px-4 py-3">
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 flex-1 truncate text-lg font-semibold">{scope === 'channel' ? page.profileName || 'Kênh này' : SCOPES[scope]}</h1>
          <select className="field" aria-label="Nguồn video" value={scope} onChange={(e) => setPicked(e.target.value as Scope)}>
            {(Object.keys(SCOPES) as Scope[]).map((key) => (
              <option key={key} value={key} disabled={key === 'channel' && !page.isProfile}>{SCOPES[key]} ({page[key].length})</option>
            ))}
          </select>
        </div>

        {videos.length > 0 && (
          <>
            <p className="mt-2">
              Trung bình <strong className="font-semibold">{compactNumber(stats.average)}</strong> {metricName}, trung vị{' '}
              <strong className="font-semibold">{compactNumber(stats.median)}</strong>.{' '}
              {stats.outliers.size > 0
                ? <span className="text-hot">{stats.outliers.size} video đạt từ {multiplier}× trung bình.</span>
                : `Chưa có video nào đạt ${multiplier}× trung bình.`}
            </p>
            {stats.metric === 'likes' && <p className="mt-1 text-xs text-muted">Trang này không công bố lượt xem, nên số liệu tính theo lượt thích.</p>}
            <Spread videos={videos} stats={stats} />
          </>
        )}

        <div className="mt-3 grid grid-cols-2 gap-2">
          {page.isProfile && scope === 'channel' && (
            <>
              <button className={`btn ${page.collecting ? '' : 'btn-primary'}`} onClick={() => void send({ type: 'page:collect', run: !page.collecting })}>
                {page.collecting ? `Dừng (${videos.length} video)` : 'Đọc toàn bộ kênh'}
              </button>
              <button className="btn" aria-pressed={!!page.sort} disabled={!videos.length} onClick={() => void send({ type: 'page:sort', sort: page.sort ? null : sort })}>
                {page.sort ? 'Trả lại thứ tự gốc' : 'Sắp xếp trên trang'}
              </button>
            </>
          )}
          <button className="btn" disabled={!rows.length} onClick={() => exportAs('csv')}><FileSpreadsheet size={15} /> Xuất CSV</button>
          <button className="btn" disabled={!rows.length} onClick={() => exportAs('json')}><FileJson size={15} /> Xuất JSON</button>
        </div>
      </section>

      {videos.length === 0 ? (
        <Empty title="Chưa đọc được video nào">
          {scope === 'liked' ? 'Mở mục Đã thích trong hồ sơ của bạn rồi cuộn để tải danh sách.' : 'Cuộn trang để tải video, hoặc mở trang của một kênh. Nếu vẫn trống, hãy tải lại trang.'}
        </Empty>
      ) : (
        <table className="w-full table-fixed border-collapse">
          <thead className="sticky top-0 z-10 bg-bg text-xs">
            <tr className="border-b border-line">
              <th className="px-4 py-2 text-left font-medium">
                <label className="inline-flex cursor-pointer items-center gap-1.5">
                  <input type="checkbox" className="accent-accent" checked={hotOnly} onChange={(e) => setHotOnly(e.target.checked)} /> Chỉ video nổi bật
                </label>
              </th>
              {COLUMNS.map(([key, label]) => (
                <th key={key} className={`${key === 'date' ? 'w-[74px] pr-4' : 'w-[50px]'} py-2 text-right font-medium`} aria-sort={sort.key === key ? (sort.dir === 'desc' ? 'descending' : 'ascending') : 'none'}>
                  <button className={`inline-flex items-center gap-0.5 ${sort.key === key ? 'text-accent' : 'text-muted hover:text-ink'}`} onClick={() => changeSort(key)}>
                    {sort.key === key && (sort.dir === 'desc' ? <ArrowDown size={12} /> : <ArrowUp size={12} />)}{label}
                  </button>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            {rows.slice(0, 500).map((v) => {
              const ratio = stats.outliers.get(v.id);
              return (
                <tr key={v.id} className="border-b border-line align-top hover:bg-surface">
                  <td className="py-2 pr-2 pl-4">
                    <a href={v.url} target="_blank" rel="noreferrer" className="line-clamp-2 hover:underline">{v.caption || 'Không có mô tả'}</a>
                    {ratio && <span className="text-xs font-semibold text-hot">{ratio.toFixed(1)}× trung bình</span>}
                  </td>
                  <td className="py-2 text-right">{compactNumber(v.stats.views)}</td>
                  <td className="py-2 text-right">{compactNumber(v.stats.likes)}</td>
                  <td className="py-2 text-right">{compactNumber(v.stats.comments)}</td>
                  <td className="py-2 pr-4 text-right text-xs leading-[19px] text-muted">{isoDate(v.createdAt).slice(2) || '–'}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {rows.length > 500 && <p className="px-4 py-3 text-xs text-muted">Bảng hiển thị 500 dòng đầu. Tệp xuất ra có đủ {rows.length} video.</p>}
    </>
  );
}
