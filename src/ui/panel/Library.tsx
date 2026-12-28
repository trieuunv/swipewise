import { Pencil, Trash2 } from 'lucide-react';
import { useMemo, useState, type FormEvent } from 'react';
import { bookmarkLink, deleteBookmark, parseTags, saveBookmark } from '../../shared/bookmarks';
import { clock, isoDate } from '../../shared/format';
import type { Bookmark } from '../../shared/types';
import { Empty } from '../components/controls';
import { useBookmarks } from '../hooks';

function Editor({ bookmark, onClose }: { bookmark: Bookmark; onClose: () => void }) {
  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    await saveBookmark({ ...bookmark, tags: parseTags(String(form.get('tags'))), note: String(form.get('note')).trim() });
    onClose();
  };
  return (
    <form className="mt-2 grid gap-2" onSubmit={(e) => void submit(e)}>
      <label className="text-xs text-muted">Nhãn, cách nhau bằng dấu phẩy
        <input name="tags" autoFocus className="field mt-1 w-full" defaultValue={bookmark.tags.join(', ')} />
      </label>
      <label className="text-xs text-muted">Ghi chú
        <textarea name="note" rows={3} className="field mt-1 w-full" defaultValue={bookmark.note} />
      </label>
      <div className="flex justify-end gap-2">
        <button type="button" className="btn" onClick={onClose}>Hủy</button>
        <button className="btn btn-primary">Lưu</button>
      </div>
    </form>
  );
}

export function Library() {
  const bookmarks = useBookmarks();
  const [query, setQuery] = useState('');
  const [tag, setTag] = useState('');
  const [editing, setEditing] = useState('');
  const [removed, setRemoved] = useState<Bookmark | null>(null);

  const tags = useMemo(() => [...new Set(bookmarks?.flatMap((b) => b.tags))].sort((a, b) => a.localeCompare(b, 'vi')), [bookmarks]);
  if (!bookmarks) return null;
  const needle = query.trim().toLowerCase();
  const shown = bookmarks.filter(
    (b) => (!tag || b.tags.includes(tag)) && (!needle || `${b.caption} ${b.author} ${b.note} ${b.tags.join(' ')}`.toLowerCase().includes(needle)),
  );
  const remove = async (b: Bookmark) => {
    await deleteBookmark(b.id);
    setRemoved(b);
  };
  const undo = async () => {
    if (removed) await saveBookmark(removed);
    setRemoved(null);
  };

  return (
    <>
      {removed && (
        <p className="flex items-center justify-between border-b border-line bg-raise px-4 py-2" role="status">
          Đã xóa khỏi thư viện
          <button className="font-semibold text-accent" onClick={() => void undo()}>Hoàn tác</button>
        </p>
      )}
      {bookmarks.length === 0 ? (
        <Empty title="Thư viện đang trống">Khi xem video, bấm nút dấu trang trên thanh công cụ để lưu lại cùng mốc thời gian, nhãn và ghi chú.</Empty>
      ) : (
        <>
          <div className="flex gap-2 border-b border-line px-4 py-3">
            <input type="search" className="field min-w-0 flex-1" placeholder="Tìm mô tả, tác giả, ghi chú" aria-label="Tìm trong thư viện" value={query} onChange={(e) => setQuery(e.target.value)} />
            {tags.length > 0 && (
              <select className="field max-w-36" aria-label="Lọc theo nhãn" value={tag} onChange={(e) => setTag(e.target.value)}>
                <option value="">Mọi nhãn</option>
                {tags.map((t) => <option key={t}>{t}</option>)}
              </select>
            )}
          </div>
          {shown.length === 0 && <Empty title="Không có kết quả">Thử từ khóa khác hoặc chọn lại nhãn.</Empty>}
          <ul>
            {shown.map((b) => (
              <li key={b.id} className="group flex gap-3 border-b border-line px-4 py-3">
                <a href={bookmarkLink(b)} target="_blank" rel="noreferrer" className="relative h-[84px] w-[60px] shrink-0 overflow-hidden rounded-sm bg-raise" aria-label={`Mở video tại ${clock(b.time)}`}>
                  {b.thumb && <img src={b.thumb} alt="" className="size-full object-cover" />}
                  {b.time > 0 && <span className="absolute right-0 bottom-0 bg-[#15181b] px-1 text-xs text-[#eef1f3]">{clock(b.time)}</span>}
                </a>
                <div className="min-w-0 flex-1">
                  <div className="flex items-start gap-1">
                    <a href={bookmarkLink(b)} target="_blank" rel="noreferrer" className="line-clamp-2 flex-1 font-medium hover:underline">{b.caption || 'Không có mô tả'}</a>
                    <button className="icon-btn" title="Sửa" aria-label="Sửa" onClick={() => setEditing(editing === b.id ? '' : b.id)}><Pencil size={14} /></button>
                    <button className="icon-btn" title="Xóa" aria-label="Xóa" onClick={() => void remove(b)}><Trash2 size={14} /></button>
                  </div>
                  <p className="text-xs text-muted">{b.author && `@${b.author}, `}lưu ngày {isoDate(b.createdAt / 1000)}</p>
                  {editing === b.id ? <Editor bookmark={b} onClose={() => setEditing('')} /> : (
                    <>
                      {b.note && <p className="mt-1 whitespace-pre-wrap">{b.note}</p>}
                      {b.tags.length > 0 && (
                        <p className="mt-1 flex flex-wrap gap-x-2">
                          {b.tags.map((t) => <button key={t} className="text-xs font-medium text-accent hover:underline" onClick={() => setTag(t)}>#{t}</button>)}
                        </p>
                      )}
                    </>
                  )}
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
