'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_LOG_SETTINGS, DEFAULT_SITE, FieldDef, LANGUAGE_NAMES, LogSettings, SiteSettings } from '@cms/shared';
import { api } from '@/lib/api';
import { Form } from '@/components/FieldEditor';

const FIELDS: FieldDef[] = [
  { name: 'pageSize', label: 'Default logs page size', type: 'number' },
  { name: 'retentionDays', label: 'Keep logs for (days)', type: 'number', help: 'Older logs are deleted daily' },
  { name: 'minLevel', label: 'Minimum level stored', type: 'select', options: ['debug', 'info', 'warn', 'error'] },
  { name: 'logRequests', label: 'Log every request (not only changes)', type: 'boolean' },
];

const SITE_FIELDS: FieldDef[] = [
  { name: 'siteName', label: 'Site name', type: 'text' },
  { name: 'homeScreenKey', label: 'Home screen key', type: 'text', help: 'The published screen shown at "/" on the website and first in the mobile app' },
  { name: 'contentWidth', label: 'Website content width', type: 'select', options: ['full', 'contained'], help: 'full = fills the whole browser width. contained = centered column' },
  { name: 'maxWidth', label: 'Max width when contained (px)', type: 'number' },
  { name: 'pagePadding', label: 'Page side padding (px)', type: 'number', help: 'Widgets set to "Full width" ignore this' },
];

export default function Settings() {
  const [site, setSite] = useState<SiteSettings>(DEFAULT_SITE);
  useEffect(() => { api('/settings/site').then(setSite); }, []);
  async function saveSite() {
    try { await api('/settings/site', { method: 'PUT', body: { ...site, languages: [site.defaultLanguage, ...site.languages.filter((l) => l !== site.defaultLanguage)], maxWidth: Number(site.maxWidth), pagePadding: Number(site.pagePadding) } }); setMsg('Site saved (website updates within ~15s)'); } catch (e: any) { setMsg(e.message); }
  }
  const [s, setS] = useState<LogSettings>(DEFAULT_LOG_SETTINGS);
  const [msg, setMsg] = useState('');
  useEffect(() => { api('/settings/logs').then(setS); }, []);
  async function save() {
    try { await api('/settings/logs', { method: 'PUT', body: { ...s, pageSize: Number(s.pageSize), retentionDays: Number(s.retentionDays) } }); setMsg('Saved'); } catch (e: any) { setMsg(e.message); }
  }
  async function clear() { if (confirm('Delete ALL logs?')) { await api('/logs', { method: 'DELETE' }); setMsg('Logs cleared'); } }
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Settings</h1>
      <div className="card max-w-xl space-y-3">
        <h2 className="font-medium">Website</h2>
        <Form fields={SITE_FIELDS} values={site as any} onChange={(v) => setSite(v as SiteSettings)} />
        <div className="space-y-2">
          <div className="label">Languages offered to visitors</div>
          <div className="flex flex-wrap gap-x-4 gap-y-1">
            {Object.entries(LANGUAGE_NAMES).map(([code, name]) => (
              <label key={code} className="flex items-center gap-1 text-sm">
                <input type="checkbox" checked={site.languages.includes(code)} disabled={code === site.defaultLanguage}
                  onChange={(e) => setSite({ ...site, languages: e.target.checked ? [...site.languages, code] : site.languages.filter((l) => l !== code) })} />{name}
              </label>
            ))}
          </div>
          <div><label className="label">Main language (used when a translation is empty)</label>
            <select className="input !w-auto" value={site.defaultLanguage} onChange={(e) => setSite({ ...site, defaultLanguage: e.target.value, languages: site.languages.includes(e.target.value) ? site.languages : [...site.languages, e.target.value] })}>
              {Object.entries(LANGUAGE_NAMES).map(([code, name]) => <option key={code} value={code}>{name}</option>)}</select></div>
          <p className="text-xs text-slate-500">Visitors see a language switcher when more than one is on. Turning a language off keeps its translations but hides them.</p>
        </div>
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={site.requireApproval} onChange={(e) => setSite({ ...site, requireApproval: e.target.checked })} />
          <span><b>Require approval before publishing</b><span className="block text-xs text-slate-500">People without the Approvals tab send a request instead of publishing. Super admins and approvers still publish directly.</span></span>
        </label>
        <button className="btn" onClick={saveSite}>Save site</button>
      </div>
      <div className="card max-w-xl space-y-3">
        <h2 className="font-medium">Logging</h2>
        <Form fields={FIELDS} values={s as any} onChange={(v) => setS(v as LogSettings)} />
        <div className="flex items-center gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-danger" onClick={clear}>Clear all logs</button><span className="text-sm text-green-600">{msg}</span></div>
      </div>
    </div>
  );
}
