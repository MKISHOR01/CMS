'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

const EMPTY = { name: '', url: '', method: 'GET', headers: '{}', dataPath: '', ttlSeconds: 60 };

export default function DataSources() {
  const [rows, setRows] = useState<any[]>([]);
  const [f, setF] = useState<any>(EMPTY);
  const [editId, setEditId] = useState<string | null>(null);
  const [err, setErr] = useState('');
  const [test, setTest] = useState<any>(null);
  const [masters, setMasters] = useState<any[]>([]);
  const load = () => api('/datasources').then(setRows);
  useEffect(() => { load(); api('/master/types').then(setMasters).catch(() => setMasters([])); }, []);
  const isMaster = String(f.url).startsWith('master:');

  async function save(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try {
      const body = { ...f, headers: JSON.parse(f.headers || '{}'), dataPath: f.dataPath || undefined, ttlSeconds: Number(f.ttlSeconds) };
      if (editId) await api(`/datasources/${editId}`, { method: 'PATCH', body }); else await api('/datasources', { body });
      setF(EMPTY); setEditId(null); load();
    } catch (e: any) { setErr(e.message); }
  }
  const edit = (d: any) => { setEditId(d.id); setF({ ...d, headers: JSON.stringify(d.headers), dataPath: d.dataPath ?? '' }); };
  async function del(id: string) { if (confirm('Delete? Widgets using it fall back to their own items.')) { await api(`/datasources/${id}`, { method: 'DELETE' }); load(); } }
  async function run(id: string) { setTest(await api(`/datasources/${id}/test`, { body: {} })); }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Data sources (dynamic APIs)</h1>
      <p className="text-sm text-slate-500">Register a JSON API, then attach it to a carousel, grid or list widget on the Data tab. The server fetches it, caches it for the TTL and maps fields into the widget.</p>
      <form onSubmit={save} className="card grid gap-3 md:grid-cols-2">
        <div><label className="label">Name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
        <div><label className="label">Source</label>
          <select className="input" value={isMaster ? 'master' : 'api'} onChange={(e) => setF({ ...f, url: e.target.value === 'master' ? `master:${masters[0]?.key ?? ''}` : '' })}>
            <option value="api">External JSON API</option><option value="master">Master data list</option>
          </select></div>
        {isMaster ? (
          <div><label className="label">Master list (field names become the keys to map: title, subtitle, image)</label>
            <select className="input" value={String(f.url).slice(7)} onChange={(e) => setF({ ...f, url: `master:${e.target.value}` })}>
              {masters.map((m) => <option key={m.key} value={m.key}>{m.name} ({m.key})</option>)}
            </select></div>
        ) : (<>
          <div><label className="label">URL</label><input className="input" value={f.url} onChange={(e) => setF({ ...f, url: e.target.value })} /></div>
          <div><label className="label">Method</label><select className="input" value={f.method} onChange={(e) => setF({ ...f, method: e.target.value })}><option>GET</option><option>POST</option></select></div>
          <div><label className="label">Data path (e.g. data.items; empty if response is an array)</label><input className="input" value={f.dataPath} onChange={(e) => setF({ ...f, dataPath: e.target.value })} /></div>
          <div><label className="label">Headers (JSON)</label><input className="input font-mono" value={f.headers} onChange={(e) => setF({ ...f, headers: e.target.value })} /></div>
          <div><label className="label">Cache TTL (seconds)</label><input className="input" type="number" value={f.ttlSeconds} onChange={(e) => setF({ ...f, ttlSeconds: e.target.value })} /></div>
        </>)}
        <div className="flex items-center gap-2 md:col-span-2"><button className="btn">{editId ? 'Update' : 'Add'} data source</button>{editId && <button type="button" className="btn-ghost" onClick={() => { setEditId(null); setF(EMPTY); }}>Cancel</button>}<span className="text-sm text-red-600">{err}</span></div>
      </form>
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Name</th><th className="th">URL</th><th className="th">Path</th><th className="th">TTL</th><th className="th" /></tr></thead>
          <tbody>{rows.map((d) => (
            <tr key={d.id} className="border-t border-slate-200 dark:border-slate-700">
              <td className="td font-medium">{d.name}</td><td className="td max-w-xs truncate">{d.url}</td><td className="td">{d.dataPath}</td><td className="td">{d.ttlSeconds}s</td>
              <td className="td flex justify-end gap-2"><button className="btn-ghost" onClick={() => run(d.id)}>Test</button><button className="btn-ghost" onClick={() => edit(d)}>Edit</button><button className="btn-danger" onClick={() => del(d.id)}>Delete</button></td>
            </tr>))}</tbody>
        </table>
      </div>
      {test && <pre className="card max-h-80 overflow-auto text-xs">{JSON.stringify(test, null, 2)}</pre>}
    </div>
  );
}
