'use client';
import { useCallback, useEffect, useState } from 'react';
import { Breakpoint, DEFAULT_THEME, Theme } from '@cms/shared';
import { api } from '@/lib/api';
import { fmt } from '@/lib/dates';
import WidgetPreview from '@/components/WidgetPreview';

const BADGE: Record<string, string> = { pending: 'bg-amber-100 text-amber-800', approved: 'bg-green-100 text-green-800', rejected: 'bg-red-100 text-red-800', cancelled: 'bg-slate-200 text-slate-700' };
const WIDTH: Record<Breakpoint, number> = { mobile: 375, tablet: 768, desktop: 1100 };

export default function Approvals() {
  const [status, setStatus] = useState('pending');
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState<any | null>(null);
  const [note, setNote] = useState('');
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [bp, setBp] = useState<Breakpoint>('mobile');
  const [err, setErr] = useState('');
  const load = useCallback(() => { api(`/approvals${status ? `?status=${status}` : ''}`).then(setRows); }, [status]);
  useEffect(() => { load(); api('/settings/theme').then(setTheme); }, [load]);

  async function view(id: string) { setErr(''); setNote(''); setOpen(await api(`/approvals/${id}`)); }
  async function decide(kind: 'approve' | 'reject') {
    setErr('');
    if (kind === 'reject' && !note.trim() && !confirm('Reject without a note? The requester will not know why.')) return;
    try { await api(`/approvals/${open.id}/${kind}`, { body: { note } }); setOpen(null); load(); } catch (e: any) { setErr(e.message); }
  }
  const snap = open?.snapshot;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Approvals</h1>
        <select className="input !w-auto" value={status} onChange={(e) => { setStatus(e.target.value); setOpen(null); }}>
          <option value="pending">Waiting for review</option><option value="">All</option><option value="approved">Approved</option><option value="rejected">Rejected</option><option value="cancelled">Replaced</option>
        </select>
      </div>
      <p className="text-sm text-slate-500">Approving publishes exactly what you see in the preview, even if the writer edited the page afterwards. Turn the review step on or off in Settings.</p>

      <div className="grid gap-4 xl:grid-cols-[minmax(0,1fr)_minmax(0,1.3fr)]">
        <div className="card overflow-x-auto p-0">
          <table className="w-full">
            <thead><tr><th className="th">Page</th><th className="th">From</th><th className="th">When</th><th className="th">Status</th></tr></thead>
            <tbody>{rows.map((r) => (
              <tr key={r.id} onClick={() => view(r.id)} className={`cursor-pointer border-t border-slate-200 hover:bg-slate-50 dark:border-slate-700 dark:hover:bg-slate-700 ${open?.id === r.id ? 'bg-indigo-50 dark:bg-slate-700' : ''}`}>
                <td className="td font-medium">{r.screen.name}</td><td className="td">{r.requestedBy}</td><td className="td whitespace-nowrap">{fmt(r.createdAt)}</td>
                <td className="td"><span className={`rounded px-2 py-0.5 text-xs ${BADGE[r.status]}`}>{r.status}</span></td>
              </tr>))}
              {rows.length === 0 && <tr><td className="td text-slate-500" colSpan={4}>Nothing here.</td></tr>}</tbody>
          </table>
        </div>

        <div className="card space-y-3">
          {!open ? <p className="text-sm text-slate-500">Select a request to review it.</p> : (
            <>
              <div><div className="font-medium">{open.screen.name} <span className="text-xs text-slate-500">/{open.screen.key}</span></div>
                <div className="text-xs text-slate-500">Requested by {open.requestedBy} · {fmt(open.createdAt)}</div>
                {open.note && <p className="mt-1 rounded bg-slate-100 p-2 text-sm dark:bg-slate-700">“{open.note}”</p>}</div>
              <div className="flex gap-2">{(['mobile', 'tablet', 'desktop'] as Breakpoint[]).map((b) => <button key={b} className={bp === b ? 'btn' : 'btn-ghost'} onClick={() => setBp(b)}>{b}</button>)}</div>
              <div className="overflow-x-auto rounded-lg bg-slate-200 p-3 dark:bg-slate-900">
                <div className="mx-auto space-y-3 p-3" style={{ width: WIDTH[bp], maxWidth: '100%', background: snap.screen.background || theme.background }}>
                  {snap.widgets.map((w: any) => <WidgetPreview key={w.id} w={w} theme={theme} bp={bp} />)}
                  {snap.widgets.length === 0 && <p className="py-6 text-center text-sm text-slate-500">This version has no visible sections.</p>}
                </div>
              </div>
              {open.status === 'pending' ? (
                <>
                  <textarea className="input" rows={2} placeholder="Note to the requester (optional)" value={note} onChange={(e) => setNote(e.target.value)} />
                  {err && <p className="text-sm text-red-600">{err}</p>}
                  <div className="flex gap-2"><button className="btn" onClick={() => decide('approve')}>Approve & publish</button><button className="btn-danger" onClick={() => decide('reject')}>Reject</button></div>
                </>
              ) : <p className="text-sm text-slate-500">{open.status} by {open.reviewedBy ?? '—'} {open.reviewNote ? `· "${open.reviewNote}"` : ''}</p>}
            </>
          )}
        </div>
      </div>
    </div>
  );
}
