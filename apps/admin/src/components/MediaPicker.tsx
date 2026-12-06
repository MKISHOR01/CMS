'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';

export interface MediaItem { id: string; url: string; originalName: string; alt?: string | null; size: number; createdAt: string }

/** Pick one image from the media library. */
export default function MediaPicker({ onPick, onClose }: { onPick: (url: string) => void; onClose: () => void }) {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [search, setSearch] = useState('');
  const [page, setPage] = useState(1);
  const [total, setTotal] = useState(0);
  const load = useCallback(() => {
    api(`/media?page=${page}&pageSize=12&search=${encodeURIComponent(search)}`).then((r) => { setItems(r.items); setTotal(r.total); }).catch(() => setItems([]));
  }, [page, search]);
  useEffect(() => { load(); }, [load]);
  const pages = Math.max(1, Math.ceil(total / 12));
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4" onClick={onClose}>
      <div className="card cms-modal max-h-[85vh] w-full max-w-3xl space-y-3 overflow-y-auto" onClick={(e) => e.stopPropagation()}>
        <div className="flex items-center gap-2">
          <h2 className="flex-1 font-medium">Choose from media library</h2>
          <input className="input !w-48" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
          <button className="btn-ghost" onClick={onClose}>Close</button>
        </div>
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {items.map((m) => (
            <button key={m.id} type="button" className="overflow-hidden rounded-lg border border-slate-200 text-left hover:border-brand dark:border-slate-700" onClick={() => onPick(m.url)}>
              <img src={m.url} alt={m.alt ?? ''} className="h-24 w-full object-cover" />
              <div className="truncate p-1 text-xs">{m.originalName}</div>
            </button>
          ))}
          {items.length === 0 && <p className="col-span-full text-sm text-slate-500">No images yet. Upload some in the Media library.</p>}
        </div>
        <div className="flex items-center justify-between text-sm">
          <span>Page {page} / {pages}</span>
          <div className="flex gap-2"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>
        </div>
      </div>
    </div>
  );
}
