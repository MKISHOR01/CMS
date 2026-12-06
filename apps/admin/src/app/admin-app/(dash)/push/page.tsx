'use client';
import { useCallback, useEffect, useState } from 'react';
import { LANGUAGE_NAMES } from '@cms/shared';
import { api } from '@/lib/api';
import { fmt } from '@/lib/dates';

export default function Push() {
  const [stats, setStats] = useState<any>(null);
  const [screens, setScreens] = useState<any[]>([]);
  const [langs, setLangs] = useState<string[]>([]);
  const [f, setF] = useState({ title: '', body: '', screenKey: '', lang: '' });
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const load = useCallback(() => { api('/push').then(setStats); }, []);
  useEffect(() => {
    load();
    api('/screens').then((r: any[]) => setScreens(r.filter((s) => s.publishedVersion)));
    api('/settings/site').then((s) => setLangs(s.languages));
  }, [load]);

  const targets = f.lang ? (stats?.languages.find((l: any) => l.lang === f.lang)?.count ?? 0) : (stats?.devices ?? 0);
  async function send(e: React.FormEvent) {
    e.preventDefault(); setMsg(null);
    if (!confirm(`Send "${f.title}" to ${targets} device${targets === 1 ? '' : 's'} now? This cannot be undone.`)) return;
    setBusy(true);
    try {
      const r = await api('/push/send', { body: { title: f.title, body: f.body, ...(f.screenKey ? { screenKey: f.screenKey } : {}), ...(f.lang ? { lang: f.lang } : {}) } });
      setMsg({ t: `Sent to ${r.sent} device${r.sent === 1 ? '' : 's'}${r.failed ? `, ${r.failed} failed or were removed` : ''}.`, ok: true });
      setF({ title: '', body: '', screenKey: '', lang: '' }); load();
    } catch (e: any) { setMsg({ t: e.message, ok: false }); }
    setBusy(false);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Push notifications</h1>
      <p className="text-sm text-slate-500">Messages to everyone who installed the mobile app and allowed notifications. Devices register themselves when the app opens.</p>
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="card"><div className="text-sm text-slate-500">Devices</div><div className="text-3xl font-bold">{stats?.devices ?? '…'}</div></div>
        {stats?.platforms.map((p: any) => <div key={p.platform} className="card"><div className="text-sm text-slate-500 capitalize">{p.platform}</div><div className="text-3xl font-bold">{p.count}</div></div>)}
      </div>

      <form onSubmit={send} className="card max-w-xl space-y-3">
        <h2 className="font-medium">New notification</h2>
        <div><label className="label">Title (max 100)</label><input className="input" maxLength={100} required value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
        <div><label className="label">Message (max 500)</label><textarea className="input" rows={3} maxLength={500} required value={f.body} onChange={(e) => setF({ ...f, body: e.target.value })} /></div>
        <div><label className="label">Open this page when tapped (optional)</label>
          <select className="input" value={f.screenKey} onChange={(e) => setF({ ...f, screenKey: e.target.value })}>
            <option value="">Just open the app</option>{screens.map((s) => <option key={s.key} value={s.key}>{s.name}</option>)}</select></div>
        {langs.length > 1 && <div><label className="label">Send to</label>
          <select className="input" value={f.lang} onChange={(e) => setF({ ...f, lang: e.target.value })}>
            <option value="">Everyone</option>{langs.map((l) => <option key={l} value={l}>People using {LANGUAGE_NAMES[l] ?? l}</option>)}</select></div>}
        {msg && <p className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</p>}
        <button className="btn" disabled={busy || targets === 0}>{targets === 0 ? 'No devices yet' : `Send to ${targets} device${targets === 1 ? '' : 's'}`}</button>
      </form>

      <div className="card overflow-x-auto p-0">
        <div className="p-3 font-medium">History</div>
        <table className="w-full"><thead><tr><th className="th">Sent</th><th className="th">Title</th><th className="th">By</th><th className="th">Delivered</th><th className="th">Failed</th></tr></thead>
          <tbody>{stats?.history.map((h: any) => <tr key={h.id} className="border-t border-slate-200 dark:border-slate-700"><td className="td whitespace-nowrap">{fmt(h.createdAt)}</td><td className="td">{h.title}</td><td className="td">{h.sentBy}</td><td className="td">{h.recipients}</td><td className="td">{h.failed}</td></tr>)}
            {stats && stats.history.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>Nothing sent yet.</td></tr>}</tbody></table>
      </div>
    </div>
  );
}
