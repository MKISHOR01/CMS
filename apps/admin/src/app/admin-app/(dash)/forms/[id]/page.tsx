'use client';
import { useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { DEFAULT_THEME, Theme } from '@cms/shared';
import Link from 'next/link';
import { api } from '@/lib/api';
import { can, useMe, useRuntime } from '@/lib/auth';
import { adminHref } from '@/lib/paths';
import FieldBuilder from '@/components/FieldBuilder';
import FormWidget from '@/components/FormWidget';

const adminLookup = (key: string) => api<string[]>(`/master/lookup/${encodeURIComponent(key)}`);

export default function FormEditor() {
  const { id } = useParams<{ id: string }>();
  const [form, setForm] = useState<any>(null);
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const me = useMe();
  const { features } = useRuntime();
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);
  const [secret, setSecret] = useState<string | undefined>(undefined); // undefined = keep what is stored
  const [test, setTest] = useState<any>(null);
  const [testing, setTesting] = useState(false);

  useEffect(() => { api(`/forms/${id}`).then(setForm); api('/settings/theme').then(setTheme); }, [id]);
  const edit = (patch: any) => { setForm((f: any) => ({ ...f, ...patch })); setDirty(true); };

  async function save() {
    try {
      const { name, description, submitLabel, successMessage, enabled, fields, notifyEmails, webhookUrl } = form;
      setForm(await api(`/forms/${id}`, { method: 'PATCH', body: { name, description: description ?? '', submitLabel, successMessage, enabled, fields, notifyEmails: notifyEmails ?? '', webhookUrl: webhookUrl ?? '', ...(secret !== undefined ? { webhookSecret: secret } : {}) } }));
      setSecret(undefined); setDirty(false); setMsg('Saved');
    } catch (e: any) { setMsg(e.message); }
    setTimeout(() => setMsg(''), 4000);
  }
  async function sendTest() {
    setTesting(true); setTest(null);
    try { if (dirty) await save(); setTest(await api(`/forms/${id}/test-notify`, { body: {} })); } catch (e: any) { setTest({ error: e.message }); }
    setTesting(false);
  }
  if (!form) return <p className="text-sm text-slate-500">Loading…</p>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{form.name} <span className="text-sm font-normal text-slate-500">{form.key}</span></h1>
          <p className="text-sm text-slate-500">Add it to a screen with the Form widget and pick "{form.name}".{dirty && ' · unsaved changes'}</p>
        </div>
        <div className="flex items-center gap-2">
          <span className="max-w-md text-sm text-red-600">{msg}</span>
          {can(me, 'submissions', features) && <Link href={adminHref(`/submissions/${id}`)} className="btn-ghost">View entries</Link>}
          <button className="btn" onClick={save}>Save</button>
        </div>
      </div>

      {(
        <div className="grid gap-4 xl:grid-cols-2">
          <div className="space-y-4">
            <div className="card grid gap-3 sm:grid-cols-2">
              <div><label className="label">Name</label><input className="input" value={form.name} onChange={(e) => edit({ name: e.target.value })} /></div>
              <div><label className="label">Submit button label</label><input className="input" value={form.submitLabel} onChange={(e) => edit({ submitLabel: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="label">Description (shown above the fields)</label><textarea className="input" rows={2} value={form.description ?? ''} onChange={(e) => edit({ description: e.target.value })} /></div>
              <div className="sm:col-span-2"><label className="label">Message after a successful submit</label><input className="input" value={form.successMessage} onChange={(e) => edit({ successMessage: e.target.value })} /></div>
              <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={form.enabled} onChange={(e) => edit({ enabled: e.target.checked })} /> Enabled (disabled forms disappear from screens and reject submissions)</label>
            </div>
            {features.formNotifications && <div className="card space-y-3">
              <h2 className="font-medium">When someone submits</h2>
              <div><label className="label">Email these people (up to 5, separated by commas)</label>
                <input className="input" placeholder="team@example.com, sales@example.com" value={form.notifyEmails ?? ''} onChange={(e) => edit({ notifyEmails: e.target.value })} /></div>
              <div><label className="label">Send the entry to another system (webhook URL)</label>
                <input className="input" placeholder="https://hooks.example.com/…" value={form.webhookUrl ?? ''} onChange={(e) => edit({ webhookUrl: e.target.value })} /></div>
              <div><label className="label">Webhook secret (signs each message so the receiver can trust it)</label>
                <input className="input" type="password" autoComplete="new-password" placeholder={form.hasWebhookSecret && secret === undefined ? '•••••••• (set. Type to replace)' : 'Optional'} value={secret ?? ''} onChange={(e) => { setSecret(e.target.value); setDirty(true); }} />
                {form.hasWebhookSecret && secret === undefined && <button type="button" className="mt-1 text-xs text-red-600 hover:underline" onClick={() => { setSecret(''); setDirty(true); }}>Remove the secret</button>}</div>
              <p className="text-xs text-slate-500">The entry is always saved first. If an email or webhook fails the visitor is not affected. Failures appear in Logs.</p>
              <div className="flex items-center gap-2">
                <button type="button" className="btn-ghost" disabled={testing} onClick={sendTest}>{testing ? 'Sending…' : 'Send a test'}</button>
                {test && (test.error ? <span className="text-sm text-red-600">{test.error}</span> : (
                  <span className="text-sm">
                    Email: <b>{test.email === 'sent' ? 'sent' : test.email === 'off' ? 'not set' : 'not sent (mail server not set up)'}</b> · Webhook: <b className={test.webhook.status === 'failed' ? 'text-red-600' : ''}>{test.webhook.status === 'ok' ? `ok (${test.webhook.code})` : test.webhook.status === 'off' ? 'not set' : `failed: ${test.webhook.error}`}</b>
                  </span>))}
              </div>
            </div>}
            <div className="card space-y-2"><h2 className="font-medium">Fields</h2>
              <FieldBuilder fields={form.fields} onChange={(fields) => edit({ fields })} /></div>
          </div>
          <div className="card h-fit space-y-2" style={{ background: theme.background }}>
            <div className="text-xs font-semibold uppercase text-slate-500">Live preview</div>
            <FormWidget key={JSON.stringify(form.fields)} preview theme={theme} loadOptions={adminLookup}
              form={{ key: form.key, name: form.name, description: form.description, submitLabel: form.submitLabel, successMessage: form.successMessage, fields: form.fields }} />
          </div>
        </div>
      )}
    </div>
  );
}
