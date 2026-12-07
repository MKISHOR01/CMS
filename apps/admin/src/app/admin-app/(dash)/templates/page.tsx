'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useRuntime } from '@/lib/auth';
interface Tpl { key: string; name: string; description: string; includes: string[]; features: string[] }
/** One-click starters. Applying only adds what is missing; nothing existing is changed or deleted. */
export default function Templates() {
  const { refresh } = useRuntime();
  const [rows, setRows] = useState<Tpl[] | null>(null);
  const [home, setHome] = useState<Record<string, boolean>>({});
  const [busy, setBusy] = useState(''); const [result, setResult] = useState<{ key: string; done: string[]; skipped: string[] } | null>(null); const [err, setErr] = useState('');
  useEffect(() => { api<Tpl[]>('/templates').then(setRows).catch((e) => setErr(e.message)); }, []);
  async function apply(t: Tpl) {
    if (!confirm(`Add the "${t.name}" starter? It only adds missing pieces and does not change or delete anything you already have.${home[t.key] ? '\n\nIt will also become your website home page.' : ''}`)) return;
    setBusy(t.key); setErr(''); setResult(null);
    try { const r = await api<{ done: string[]; skipped: string[] }>(`/templates/${t.key}/apply`, { body: { makeHome: !!home[t.key] } }); setResult({ key: t.key, ...r }); await refresh(); }
    catch (e: any) { setErr(e.message); }
    setBusy('');
  }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Starter templates</h1>
      <p className="text-sm text-slate-500">Start a new kind of site in one click. A starter turns on the modules it needs, adds collections with sample content, and publishes its pages. You can edit everything afterwards, and you can apply several.</p>
      {err && <p role="alert" className="text-sm text-red-600">{err}</p>}
      <div className="grid gap-3 md:grid-cols-2">
        {(rows ?? []).map((t) => (
          <div key={t.key} className="card space-y-2">
            <h2 className="font-semibold">{t.name}</h2>
            <p className="text-sm text-slate-500">{t.description}</p>
            <ul className="list-disc pl-5 text-sm">{t.includes.map((i) => <li key={i}>{i}</li>)}</ul>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!home[t.key]} onChange={(e) => setHome({ ...home, [t.key]: e.target.checked })} /> Make it the website home page</label>
            <button className="btn" disabled={!!busy} onClick={() => apply(t)}>{busy === t.key ? 'Adding…' : 'Use this starter'}</button>
            {result?.key === t.key && (
              <div role="status" className="rounded-lg bg-green-50 p-2 text-sm dark:bg-green-900/20">
                {result.done.map((d) => <div key={d}>✓ {d}</div>)}
                {result.skipped.map((d) => <div key={d} className="text-slate-500">• {d}</div>)}
                {result.done.length === 0 && <div>Nothing new to add.</div>}
              </div>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}
