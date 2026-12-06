'use client';
import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '@/lib/api';
import { MediaItem } from '@/components/MediaPicker';

const kb = (n: number) => (n > 1048576 ? `${(n / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(n / 1024))} KB`);

export default function Media() {
  const [items, setItems] = useState<MediaItem[]>([]);
  const [total, setTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [search, setSearch] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState('');
  const [drag, setDrag] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  const load = useCallback(() => {
    api(`/media?page=${page}&pageSize=24&search=${encodeURIComponent(search)}`).then((r) => { setItems(r.items); setTotal(r.total); });
  }, [page, search]);
  useEffect(() => { load(); }, [load]);

  async function upload(files: FileList | File[]) {
    setBusy(true); setMsg('');
    const failed: string[] = [];
    for (const f of Array.from(files)) {
      const form = new FormData(); form.append('file', f);
      try { await api('/uploads', { form }); } catch (e: any) { failed.push(`${f.name}: ${e.message}`); }
    }
    setBusy(false); setPage(1); load();
    setMsg(failed.length ? failed.join(' · ') : 'Uploaded');
    setTimeout(() => setMsg(''), 6000);
  }
  async function copy(url: string) { await navigator.clipboard?.writeText(url); setMsg('Link copied'); setTimeout(() => setMsg(''), 2000); }
  async function rename(m: MediaItem) {
    const alt = prompt('Describe this image (helps accessibility and search):', m.alt ?? '');
    if (alt === null) return;
    await api(`/media/${m.id}`, { method: 'PATCH', body: { alt } }); load();
  }
  async function del(m: MediaItem) {
    if (!confirm(`Delete "${m.originalName}"? Any screen using this image will show a broken picture.`)) return;
    await api(`/media/${m.id}`, { method: 'DELETE' }); load();
  }
  const pages = Math.max(1, Math.ceil(total / 24));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Media library</h1>
        <div className="flex items-center gap-2">
          <span className="text-sm text-green-600">{msg}</span>
          <input className="input !w-48" placeholder="Search…" value={search} onChange={(e) => { setSearch(e.target.value); setPage(1); }} />
        </div>
      </div>

      <div
        className={`card flex cursor-pointer flex-col items-center gap-2 border-dashed py-8 text-center ${drag ? 'border-brand bg-indigo-50 dark:bg-slate-700' : ''}`}
        onClick={() => input.current?.click()}
        onDragOver={(e) => { e.preventDefault(); setDrag(true); }} onDragLeave={() => setDrag(false)}
        onDrop={(e) => { e.preventDefault(); setDrag(false); if (e.dataTransfer.files.length) upload(e.dataTransfer.files); }}
      >
        <div className="font-medium">{busy ? 'Uploading…' : 'Drop images here or click to choose'}</div>
        <div className="text-xs text-slate-500">PNG, JPG, GIF or WebP, up to 5 MB each. You can select several.</div>
        <input ref={input} type="file" accept="image/png,image/jpeg,image/gif,image/webp" multiple hidden onChange={(e) => { if (e.target.files?.length) upload(e.target.files); e.target.value = ''; }} />
      </div>

      <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-6">
        {items.map((m) => (
          <div key={m.id} className="card overflow-hidden !p-0">
            <img src={m.url} alt={m.alt ?? ''} className="h-32 w-full object-cover" />
            <div className="space-y-2 p-2">
              <div className="truncate text-sm font-medium" title={m.originalName}>{m.originalName}</div>
              <div className="text-xs text-slate-500">{kb(m.size)} · {new Date(m.createdAt).toLocaleDateString()}</div>
              {m.alt && <div className="truncate text-xs italic text-slate-500" title={m.alt}>{m.alt}</div>}
              <div className="flex flex-wrap gap-1">
                <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => copy(m.url)}>Copy link</button>
                <button className="btn-ghost !px-2 !py-1 text-xs" onClick={() => rename(m)}>Describe</button>
                <button className="btn-danger !px-2 !py-1 text-xs" onClick={() => del(m)}>Delete</button>
              </div>
            </div>
          </div>
        ))}
        {items.length === 0 && <p className="col-span-full text-sm text-slate-500">No images yet.</p>}
      </div>
      <div className="flex items-center justify-between text-sm">
        <span>{total} images · page {page} / {pages}</span>
        <div className="flex gap-2"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Prev</button><button className="btn-ghost" disabled={page >= pages} onClick={() => setPage(page + 1)}>Next</button></div>
      </div>
    </div>
  );
}
