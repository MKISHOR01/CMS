'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Breakpoint, DEFAULT_SITE, DEFAULT_THEME, LANGUAGE_NAMES, SiteSettings, Theme, WIDGET_CATALOG, WidgetDto, contentFields } from '@cms/shared';
import { api } from '@/lib/api';
import { Form } from '@/components/FieldEditor';
import WidgetPreview from '@/components/WidgetPreview';
import PublishBar from '@/components/PublishBar';
import { fromLocalInput, toLocalInput } from '@/lib/dates';

const WIDTH: Record<Breakpoint, number> = { mobile: 375, tablet: 768, desktop: 1100 };

/** Simple editor: change text, images and slides of the sections that already exist. No styles, no structure. */
export default function ContentEditor() {
  const { id } = useParams<{ id: string }>();
  const [screen, setScreen] = useState<any>(null);
  const [widgets, setWidgets] = useState<WidgetDto[]>([]);
  const [dirty, setDirty] = useState<Set<string>>(new Set());
  const [sel, setSel] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [forms, setForms] = useState<any[]>([]);
  const [bp, setBp] = useState<Breakpoint>('mobile');
  const [msg, setMsg] = useState<{ text: string; ok: boolean } | null>(null);
  const [busy, setBusy] = useState(false);
  const [site, setSite] = useState<SiteSettings>(DEFAULT_SITE);
  const [lang, setLang] = useState(''); // '' = the default language

  const load = useCallback(async () => {
    const s = await api(`/screens/${id}`);
    setScreen(s); setWidgets(s.widgets); setDirty(new Set());
    setSel((cur) => cur ?? s.widgets[0]?.id ?? null);
  }, [id]);
  useEffect(() => {
    load();
    api('/settings/theme').then(setTheme);
    api('/forms').then(setForms).catch(() => setForms([]));
    api('/settings/site').then(setSite);
  }, [load]);

  const flash = (text: string, ok = true) => { setMsg({ text, ok }); setTimeout(() => setMsg(null), 5000); };
  const current = widgets.find((w) => w.id === sel);
  const edit = (patch: Partial<WidgetDto>) => {
    setWidgets((ws) => ws.map((w) => (w.id === sel ? { ...w, ...patch } : w)));
    setDirty((d) => new Set(d).add(sel!));
  };
  const toggle = (w: WidgetDto) => {
    setWidgets((ws) => ws.map((x) => (x.id === w.id ? { ...x, visible: !x.visible } : x)));
    setDirty((d) => new Set(d).add(w.id));
  };

  async function saveAll(): Promise<boolean> {
    for (const wid of Array.from(dirty)) {
      const w = widgets.find((x) => x.id === wid);
      if (!w) continue;
      try { await api(`/widgets/${wid}`, { method: 'PATCH', body: { props: w.props, visible: w.visible, startAt: w.startAt ?? null, endAt: w.endAt ?? null, translations: Object.fromEntries(Object.entries(w.translations ?? {}).filter(([l]) => site.languages.includes(l))) } }); }
      catch (e: any) { flash(`${w.name || w.type}: ${e.message}`, false); return false; }
    }
    setDirty(new Set());
    return true;
  }
  async function save() { setBusy(true); if (await saveAll()) flash('Saved. Visitors will see it after you publish.'); setBusy(false); }
  if (!screen) return <p className="text-sm text-slate-500">Loading…</p>;
  const fields = current ? contentFields(current.type) : [];
  const label = (w: WidgetDto) => w.name || WIDGET_CATALOG[w.type]?.label || w.type;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{screen.name}</h1>
          <p className="text-sm text-slate-500">
            {screen.publishedVersion ? 'This page is live.' : 'This page is not published yet.'}
            {dirty.size > 0 && <b className="text-amber-600"> · {dirty.size} section{dirty.size > 1 ? 's' : ''} with unsaved changes</b>}
          </p>
        </div>
        <div className="flex items-center gap-2">
          {msg && <span className={`max-w-md text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.text}</span>}
          <button className="btn-ghost" disabled={busy || dirty.size === 0} onClick={save}>Save draft</button>
        </div>
      </div>
      <PublishBar screenId={id} prepare={saveAll} onPublished={load} />

      <div className="grid gap-4 xl:grid-cols-[240px_minmax(0,1fr)_360px]">
        <div className="card space-y-2">
          <div className="font-medium">Sections</div>
          {widgets.map((w) => (
            <div key={w.id} className={`flex items-center gap-2 rounded-lg border p-2 text-sm ${sel === w.id ? 'border-brand bg-indigo-50 dark:bg-slate-700' : 'border-slate-200 dark:border-slate-700'}`}>
              <button className="min-w-0 flex-1 truncate text-left" onClick={() => setSel(w.id)}>
                <span className={w.visible ? '' : 'line-through opacity-50'}>{label(w)}</span>
                {dirty.has(w.id) && <span className="ml-1 text-amber-600">●</span>}
                <span className="block text-xs text-slate-400">{WIDGET_CATALOG[w.type]?.label}</span>
              </button>
              <button title={w.visible ? 'Hide this section' : 'Show this section'} onClick={() => toggle(w)}>{w.visible ? '👁' : '🚫'}</button>
            </div>
          ))}
          {widgets.length === 0 && <p className="text-sm text-slate-500">This page has no sections yet. A technical user can add them.</p>}
        </div>

        <div className="card min-w-0">
          <div className="mb-3 flex items-center gap-2">
            {(['mobile', 'tablet', 'desktop'] as Breakpoint[]).map((b) => <button key={b} className={bp === b ? 'btn' : 'btn-ghost'} onClick={() => setBp(b)}>{b}</button>)}
          </div>
          <div className="overflow-x-auto rounded-lg bg-slate-200 p-3 dark:bg-slate-900">
            <div className="mx-auto space-y-3 p-3" style={{ width: WIDTH[bp], maxWidth: '100%', background: screen.background || theme.background }}>
              {widgets.filter((w) => w.visible).map((w) => (
                <div key={w.id} onClick={() => setSel(w.id)} className={`cursor-pointer ${sel === w.id ? 'outline outline-2 outline-offset-2 outline-indigo-500' : ''}`}>
                  <WidgetPreview w={w.type === 'form' ? { ...w, props: { ...w.props, form: forms.find((f) => f.key === w.props.formKey) } } as any : w} theme={theme} bp={bp} />
                </div>
              ))}
            </div>
          </div>
        </div>

        <div className="card space-y-3">
          {!current && <p className="text-sm text-slate-500">Select a section to edit it.</p>}
          {current && (
            <>
              <div className="font-medium">{label(current)}</div>
              {current.dataSourceId && (
                <p className="rounded-lg bg-amber-50 p-2 text-xs text-amber-800 dark:bg-slate-700 dark:text-amber-300">
                  The items in this section are filled in automatically from a data source, so editing them here has no effect. You can still change its other text.
                </p>
              )}
              {site.languages.length > 1 && (
                <div>
                  <label className="label">Language</label>
                  <select className="input" value={lang} onChange={(e) => setLang(e.target.value)}>
                    <option value="">{LANGUAGE_NAMES[site.defaultLanguage] ?? site.defaultLanguage} (main)</option>
                    {site.languages.filter((l) => l !== site.defaultLanguage).map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l] ?? l}</option>)}
                  </select>
                  {lang && <p className="mt-1 text-xs text-slate-500">Leave a box empty to use the main language text.</p>}
                </div>
              )}
              {fields.length === 0
                ? <p className="text-sm text-slate-500">Nothing to edit in this section.</p>
                : lang
                  ? <Form fields={fields} values={current.translations?.[lang] ?? {}} onChange={(v) => edit({ translations: { ...(current.translations ?? {}), [lang]: v } })} />
                  : <Form fields={fields} values={current.props} onChange={(props) => edit({ props })} />}
              <details className="rounded-lg border border-slate-200 p-2 text-sm dark:border-slate-700" open={!!(current.startAt || current.endAt)}>
                <summary className="cursor-pointer font-medium">Schedule {(current.startAt || current.endAt) && '🕒'}</summary>
                <div className="mt-2 space-y-2">
                  <p className="text-xs text-slate-500">Show this section only between these times (your local time). Leave empty for no limit.</p>
                  <div><label className="label">Show from</label><input className="input" type="datetime-local" value={toLocalInput(current.startAt)} onChange={(e) => edit({ startAt: fromLocalInput(e.target.value) })} /></div>
                  <div><label className="label">Hide after</label><input className="input" type="datetime-local" value={toLocalInput(current.endAt)} onChange={(e) => edit({ endAt: fromLocalInput(e.target.value) })} /></div>
                  {(current.startAt || current.endAt) && <button className="btn-ghost" onClick={() => edit({ startAt: null, endAt: null })}>Clear schedule</button>}
                </div>
              </details>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
