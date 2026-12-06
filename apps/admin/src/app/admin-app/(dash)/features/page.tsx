'use client';
import { useCallback, useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { useRuntime } from '@/lib/auth';

interface Item { key: string; label: string; description: string; group: string; note?: string; enabled: boolean; status: 'off' | 'ready' | 'needs_setup' | 'attention'; missing: { integration: string; integrationLabel: string; field: string; fieldLabel: string; reason: string; required: boolean }[] }
interface Field { name: string; label: string; type: string; secret: boolean; options?: string[]; help?: string; placeholder?: string; env?: string; source: 'db' | 'env' | 'default' | 'none'; value?: any; isSet?: boolean }
interface Integration { key: string; label: string; description: string; fields: Field[] }

const BADGE: Record<Item['status'], { text: string; cls: string }> = {
  off: { text: 'Off', cls: 'bg-slate-200 text-slate-700 dark:bg-slate-700 dark:text-slate-200' },
  ready: { text: 'On', cls: 'bg-green-100 text-green-800' },
  needs_setup: { text: 'Needs setup', cls: 'bg-red-100 text-red-800' },
  attention: { text: 'On · setup recommended', cls: 'bg-amber-100 text-amber-800' },
};
const SOURCE: Record<Field['source'], string> = { db: 'saved here', env: "from the server's settings", default: 'built-in default (not configured)', none: 'not set' };

export default function FeaturesPage() {
  const { refresh } = useRuntime();
  const [items, setItems] = useState<Item[]>([]);
  const [ints, setInts] = useState<Integration[]>([]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState<string | null>(null);

  const load = useCallback(async () => {
    const [f, i] = await Promise.all([api('/features'), api('/integrations')]);
    setItems(f.items); setInts(i);
  }, []);
  useEffect(() => { load().catch((e) => setErr(e.message)); }, [load]);

  async function toggle(it: Item) {
    setErr(''); setBusy(it.key);
    try {
      const r = await api('/features', { method: 'PUT', body: { features: { [it.key]: !it.enabled } } });
      setItems(r.items); await refresh();
    } catch (e: any) { setErr(e.message); }
    setBusy(null);
  }
  const groups = Array.from(new Set(items.map((i) => i.group)));
  const goto = (integration: string) => document.getElementById(`integration-${integration}`)?.scrollIntoView({ behavior: 'smooth', block: 'start' });

  return (
    <div className="max-w-5xl space-y-8">
      <div>
        <h1 className="text-2xl font-semibold">Features & keys</h1>
        <p className="text-sm text-slate-500">
          Switch features on or off for the whole site, and enter the keys and servers they need. Changes apply at once and nothing needs restarting.
          Turning a feature off hides it and stops it working, but never deletes your data.
        </p>
        {err && <p className="mt-2 text-sm text-red-600">{err}</p>}
      </div>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Features</h2>
        {groups.map((g) => (
          <div key={g} className="card space-y-1 p-0">
            <div className="border-b border-slate-200 px-4 py-2 text-xs font-semibold uppercase text-slate-500 dark:border-slate-700">{g}</div>
            {items.filter((i) => i.group === g).map((it) => (
              <div key={it.key} className="flex flex-col gap-2 border-b border-slate-100 px-4 py-3 last:border-0 dark:border-slate-700 sm:flex-row sm:items-start sm:gap-4">
                <label className="flex shrink-0 cursor-pointer items-center gap-2 sm:mt-0.5">
                  <input type="checkbox" role="switch" className="h-5 w-9 cursor-pointer accent-indigo-600" checked={it.enabled} disabled={busy === it.key} onChange={() => toggle(it)} aria-label={`Turn ${it.label} ${it.enabled ? 'off' : 'on'}`} />
                </label>
                <div className="min-w-0 flex-1 space-y-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-medium">{it.label}</span>
                    <span className={`rounded px-2 py-0.5 text-xs ${BADGE[it.status].cls}`}>{BADGE[it.status].text}</span>
                  </div>
                  <p className="text-sm text-slate-500">{it.description}</p>
                  {it.enabled && it.missing.map((m) => (
                    <p key={m.integration + m.field} className={`text-xs ${m.required ? 'text-red-700' : 'text-amber-700'}`}>
                      {m.required ? 'Required' : 'Recommended'}: {m.fieldLabel} ({m.integrationLabel}) {m.reason}.{' '}
                      <button className="underline" onClick={() => goto(m.integration)}>Set it up</button>
                    </p>
                  ))}
                  {!it.enabled && it.note && <p className="text-xs text-slate-400">{it.note}</p>}
                </div>
              </div>
            ))}
          </div>
        ))}
      </section>

      <section className="space-y-4">
        <h2 className="text-lg font-semibold">Keys & connections</h2>
        <p className="text-sm text-slate-500">
          Passwords and secret keys are encrypted before they are stored and can never be viewed again, only replaced or removed.
          Anything left empty here falls back to the server's own settings (shown as "from the server's settings").
        </p>
        {ints.map((i) => <IntegrationCard key={i.key} data={i} onSaved={async () => { await load(); await refresh(); }} />)}
        <div className="card text-sm text-slate-500">
          <b>Not editable here:</b> the database address and the two login signing secrets (<code>JWT_ACCESS_SECRET</code>, <code>JWT_REFRESH_SECRET</code>) stay in the server's environment on purpose.
          If someone gained dashboard access, they must not be able to change or read the keys that protect every sign-in.
        </div>
      </section>
    </div>
  );
}

function IntegrationCard({ data, onSaved }: { data: Integration; onSaved: () => Promise<void> }) {
  const [draft, setDraft] = useState<Record<string, any>>({});
  const [replacing, setReplacing] = useState<Set<string>>(new Set());
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [testTo, setTestTo] = useState('');
  const [test, setTest] = useState<{ ok: boolean; message: string } | null>(null);
  const dirty = Object.keys(draft).length > 0;
  const set = (name: string, v: any) => setDraft((d) => ({ ...d, [name]: v }));
  const say = (t: string, ok = true) => { setMsg({ t, ok }); setTimeout(() => setMsg(null), 7000); };

  async function save() {
    setBusy(true); setTest(null);
    try { await api(`/integrations/${data.key}`, { method: 'PUT', body: { values: draft } }); setDraft({}); setReplacing(new Set()); await onSaved(); say('Saved. It is in use right away.'); }
    catch (e: any) { say(e.message, false); }
    setBusy(false);
  }
  async function runTest() {
    setBusy(true); setTest(null);
    try {
      if (dirty) { await api(`/integrations/${data.key}`, { method: 'PUT', body: { values: draft } }); setDraft({}); setReplacing(new Set()); await onSaved(); }
      setTest(await api(data.key === 'email' ? '/integrations/email/test' : '/integrations/storage/test', { body: data.key === 'email' ? { to: testTo } : {} }));
    } catch (e: any) { setTest({ ok: false, message: e.message }); }
    setBusy(false);
  }

  return (
    <div id={`integration-${data.key}`} className="card scroll-mt-4 space-y-4">
      <div><h3 className="font-semibold">{data.label}</h3><p className="text-sm text-slate-500">{data.description}</p></div>
      <div className="grid gap-4 sm:grid-cols-2">
        {data.fields.map((f) => {
          const shown = f.name in draft ? draft[f.name] : f.value ?? '';
          return (
            <div key={f.name} className={f.type === 'boolean' ? 'self-end' : ''}>
              {f.type !== 'boolean' && <label className="label">{f.label}</label>}
              {f.secret ? (
                f.isSet && !replacing.has(f.name) && !(f.name in draft) ? (
                  <div className="flex items-center gap-2">
                    <span className="input !w-auto font-mono tracking-widest text-slate-400">••••••••</span>
                    <button className="btn-ghost" onClick={() => setReplacing(new Set(replacing).add(f.name))}>Replace</button>
                    {f.source === 'db' && <button className="btn-ghost text-red-600" onClick={() => set(f.name, '')}>Remove</button>}
                  </div>
                ) : f.name in draft && draft[f.name] === '' ? (
                  <div className="flex items-center gap-2 text-sm text-red-600">Will be removed when you save <button className="underline" onClick={() => setDraft(({ [f.name]: _, ...r }) => r)}>Undo</button></div>
                ) : (
                  <input className="input" type="password" autoComplete="new-password" placeholder={f.placeholder ?? 'Enter the secret'} value={draft[f.name] ?? ''} onChange={(e) => set(f.name, e.target.value)} />
                )
              ) : f.type === 'select' ? (
                <select className="input" value={shown} onChange={(e) => set(f.name, e.target.value)}>{f.options?.map((o) => <option key={o} value={o}>{o === 's3' ? 's3 (AWS S3, R2, MinIO)' : o === 'local' ? 'local (this server\'s disk)' : o}</option>)}</select>
              ) : f.type === 'boolean' ? (
                <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!shown} onChange={(e) => set(f.name, e.target.checked)} />{f.label}</label>
              ) : (
                <input className="input" type={f.type === 'number' ? 'number' : 'text'} placeholder={f.placeholder} value={shown} onChange={(e) => set(f.name, e.target.value)} />
              )}
              <p className="mt-1 text-xs text-slate-400">
                {f.help && <>{f.help} · </>}{SOURCE[f.source]}{f.source === 'env' && f.env ? ` (${f.env})` : ''}
              </p>
            </div>
          );
        })}
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button className="btn" disabled={busy || !dirty} onClick={save}>Save</button>
        {dirty && <button className="btn-ghost" onClick={() => { setDraft({}); setReplacing(new Set()); }}>Discard changes</button>}
        {msg && <span className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</span>}
      </div>

      {(data.key === 'email' || data.key === 'storage') && (
        <div className="space-y-2 rounded-lg bg-slate-50 p-3 dark:bg-slate-900">
          <div className="text-sm font-medium">Check that it works</div>
          <div className="flex flex-wrap items-center gap-2">
            {data.key === 'email' && <input className="input !w-64" type="email" placeholder="Send a test email to…" value={testTo} onChange={(e) => setTestTo(e.target.value)} />}
            <button className="btn-ghost" disabled={busy || (data.key === 'email' && !testTo)} onClick={runTest}>{data.key === 'email' ? 'Send test email' : 'Test storage'}</button>
            {dirty && <span className="text-xs text-slate-500">Your unsaved changes are saved first.</span>}
          </div>
          {test && <p className={`text-sm ${test.ok ? 'text-green-700' : 'text-red-700'}`}>{test.ok ? '✓ ' : '✗ '}{test.message}</p>}
        </div>
      )}
    </div>
  );
}
