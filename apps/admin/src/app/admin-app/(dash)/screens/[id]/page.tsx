'use client';
import { useCallback, useEffect, useState } from 'react';
import { useParams } from 'next/navigation';
import { Breakpoint, DEFAULT_THEME, LANGUAGE_NAMES, SiteSettings, STYLE_FIELDS, Theme, WIDGET_CATALOG, WIDGET_TYPES, WidgetDto, WidgetType, contentFields } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe, useRuntime } from '@/lib/auth';
import { Form } from '@/components/FieldEditor';
import AnimatedPreview from '@/components/AnimatedPreview';
import AnimationForm from '@/components/AnimationForm';
import PublishBar from '@/components/PublishBar';
import { fromLocalInput, toLocalInput } from '@/lib/dates';

const WIDTH: Record<Breakpoint, number> = { mobile: 375, tablet: 768, desktop: 1100 };
type Tab = 'content' | 'style' | 'responsive' | 'data' | 'schedule' | 'translate' | 'animation';
const KEYS = ['titleKey', 'subtitleKey', 'imageKey'];

const safeParse = (v: any) => { if (v && typeof v === 'object') return v; try { return JSON.parse(v || '{}'); } catch { return {}; } };

export default function ScreenEditor() {
  const { id } = useParams<{ id: string }>();
  const me = useMe();
  const runtime = useRuntime();
  const canStructure = me.role !== 'editor';
  const [screen, setScreen] = useState<any>(null);
  const [widgets, setWidgets] = useState<WidgetDto[]>([]);
  const [sel, setSel] = useState<string | null>(null);
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [sources, setSources] = useState<any[]>([]);
  const [versions, setVersions] = useState<any[]>([]);
  const [forms, setForms] = useState<any[]>([]);
  const site: SiteSettings = runtime.site;
  const [lang, setLang] = useState(() => site.languages.find((l) => l !== site.defaultLanguage) ?? '');
  const [bp, setBp] = useState<Breakpoint>('mobile');
  const [tab, setTab] = useState<Tab>('content');
  const [plays, setPlays] = useState<Record<string, number>>({}); // per section: how many times Play was pressed
  const [addType, setAddType] = useState<WidgetType>('banner');
  const [msg, setMsg] = useState('');
  const [dirty, setDirty] = useState(false);

  const load = useCallback(async () => {
    const s = await api(`/screens/${id}`);
    setScreen(s); setWidgets(s.widgets); setDirty(false);
    api(`/screens/${id}/versions`).then(setVersions);
  }, [id]);
  useEffect(() => {
    load();
    api('/settings/theme').then(setTheme);
    api('/datasources').then(setSources).catch(() => setSources([]));
    api('/forms').then(setForms).catch(() => setForms([]));
  }, [load]);

  const flash = (m: string) => { setMsg(m); setTimeout(() => setMsg(''), 2500); };
  const current = widgets.find((w) => w.id === sel);
  const patchLocal = (p: Partial<WidgetDto>) => { setWidgets((ws) => ws.map((w) => (w.id === sel ? { ...w, ...p } : w))); setDirty(true); };

  async function saveWidget(): Promise<boolean> {
    if (!current) return true;
    try {
      // translations for languages that were switched off are dropped instead of failing the save
      const translations = Object.fromEntries(Object.entries(current.translations ?? {}).filter(([l]) => site.languages.includes(l)));
      await api(`/widgets/${current.id}`, { method: 'PATCH', body: { name: current.name ?? '', visible: current.visible, props: current.props, style: current.style, responsive: current.responsive, dataSourceId: current.dataSourceId ?? null, startAt: current.startAt ?? null, endAt: current.endAt ?? null, translations } });
      setDirty(false); flash('Saved'); return true;
    } catch (e: any) { flash(e.message); return false; }
  }
  /** PublishBar calls this first so nothing typed is lost. */
  async function prepare() {
    if (!dirty) return true;
    return saveWidget();
  }
  async function add() { const w = await api(`/screens/${id}/widgets`, { body: { type: addType } }); setWidgets([...widgets, w]); setSel(w.id); }
  async function remove(wid: string) { if (!confirm('Delete widget?')) return; await api(`/widgets/${wid}`, { method: 'DELETE' }); setWidgets(widgets.filter((w) => w.id !== wid)); setSel(null); }
  async function dup(wid: string) { await api(`/widgets/${wid}/duplicate`, { body: {} }); load(); }
  async function move(i: number, d: number) {
    const n = [...widgets]; const j = i + d; if (j < 0 || j >= n.length) return;
    [n[i], n[j]] = [n[j], n[i]]; setWidgets(n);
    await api(`/screens/${id}/widgets/reorder`, { method: 'PUT', body: { ids: n.map((w) => w.id) } });
  }
  async function toggleVisible(w: WidgetDto) {
    const nv = !w.visible; setWidgets(widgets.map((x) => (x.id === w.id ? { ...x, visible: nv } : x)));
    await api(`/widgets/${w.id}`, { method: 'PATCH', body: { visible: nv } });
  }
  async function saveScreen(patch: any) { setScreen({ ...screen, ...patch }); await api(`/screens/${id}`, { method: 'PATCH', body: patch }); flash('Screen updated'); }
  async function rollback(v: number) {
    if (!confirm(`Load version ${v} into the editor? (Does not publish.)`)) return;
    await api(`/screens/${id}/rollback/${v}`, { body: {} }); load(); flash(`Loaded v${v}`);
  }

  const entry = current ? WIDGET_CATALOG[current.type] : null;
  const previewWidth = WIDTH[bp];
  const resp = current?.responsive ?? {};
  const setResp = (b: Breakpoint, k: string, v: any) => patchLocal({ responsive: { ...resp, [b]: { ...(resp[b] ?? {}), [k]: v } } });

  if (!screen) return <p className="text-sm text-slate-500">Loading…</p>;
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">{screen.name} <span className="text-sm font-normal text-slate-500">/{screen.key}</span></h1>
          <p className="text-sm text-slate-500">{screen.publishedVersion ? `Live: v${screen.publishedVersion}` : 'Not published'}{dirty && ' · unsaved changes'}</p>
        </div>
        <div className="flex items-center gap-2">
          {msg && <span className="text-sm text-green-600">{msg}</span>}
          {canStructure && screen.publishedVersion && <button className="btn-ghost" onClick={async () => { await api(`/screens/${id}/unpublish`, { body: {} }); load(); }}>Unpublish</button>}
        </div>
      </div>

      <PublishBar screenId={id} prepare={prepare} onPublished={load} />

      {canStructure && (
        <details className="card">
          <summary className="cursor-pointer text-sm font-medium">Screen settings & versions</summary>
          <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <div><label className="label">Name</label><input className="input" defaultValue={screen.name} onBlur={(e) => saveScreen({ name: e.target.value })} /></div>
            <div><label className="label">Title</label><input className="input" defaultValue={screen.title} onBlur={(e) => saveScreen({ title: e.target.value })} /></div>
            <div><label className="label">Background color</label><input className="input" defaultValue={screen.background ?? ''} onBlur={(e) => saveScreen({ background: e.target.value })} /></div>
            <div><label className="label">Nav order</label><input className="input" type="number" defaultValue={screen.navOrder} onBlur={(e) => saveScreen({ navOrder: Number(e.target.value) })} /></div>
            <div><label className="label">Nav icon</label><input className="input" defaultValue={screen.navIcon ?? ''} onBlur={(e) => saveScreen({ navIcon: e.target.value })} /></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={screen.showInNav} onChange={(e) => saveScreen({ showInNav: e.target.checked })} /> Show in app navigation</label>
          </div>
          {site.languages.filter((l) => l !== site.defaultLanguage).map((l) => {
            const t = (screen.translations ? safeParse(screen.translations) : {})[l] ?? {};
            const save = (k: 'name' | 'title', v: string) => saveScreen({ translations: { ...safeParse(screen.translations), [l]: { ...t, [k]: v } } });
            return (
              <div key={l} className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <div className="self-end text-sm font-medium">{LANGUAGE_NAMES[l] ?? l}</div>
                <div><label className="label">Name in {LANGUAGE_NAMES[l] ?? l}</label><input className="input" defaultValue={t.name ?? ''} onBlur={(e) => save('name', e.target.value)} /></div>
                <div><label className="label">Title in {LANGUAGE_NAMES[l] ?? l}</label><input className="input" defaultValue={t.title ?? ''} onBlur={(e) => save('title', e.target.value)} /></div>
              </div>
            );
          })}
          <div className="mt-3 flex flex-wrap gap-2 text-sm">
            {versions.map((v) => <button key={v.id} className="btn-ghost" onClick={() => rollback(v.version)}>v{v.version} · {new Date(v.createdAt).toLocaleString()}</button>)}
            {versions.length === 0 && <span className="text-slate-500">No published versions yet.</span>}
          </div>
        </details>
      )}

      <div className="grid gap-4 xl:grid-cols-[260px_minmax(0,1fr)_340px]">
        <div className="card space-y-2">
          <div className="font-medium">Widgets</div>
          {widgets.map((w, i) => (
            <div key={w.id} className={`flex items-center gap-1 rounded-lg border p-2 text-sm ${sel === w.id ? 'border-brand bg-indigo-50 dark:bg-slate-700' : 'border-slate-200 dark:border-slate-700'}`}>
              <button className="min-w-0 flex-1 truncate text-left" onClick={() => { setSel(w.id); setTab('content'); }}>
                <span className={w.visible ? '' : 'line-through opacity-50'}>{w.name || w.type}</span>{(w.startAt || w.endAt) && <span title="Scheduled"> 🕒</span>}
                <span className="ml-1 text-xs text-slate-400">{w.type}</span>
              </button>
              {canStructure && (
                <>
                  <button title="Up" onClick={() => move(i, -1)}>↑</button>
                  <button title="Down" onClick={() => move(i, 1)}>↓</button>
                  <button title="Show/hide" onClick={() => toggleVisible(w)}>{w.visible ? '👁' : '🚫'}</button>
                  <button title="Duplicate" onClick={() => dup(w.id)}>⧉</button>
                  <button title="Delete" onClick={() => remove(w.id)}>🗑</button>
                </>
              )}
            </div>
          ))}
          {canStructure && (
            <div className="flex gap-2 pt-2">
              <select className="input" value={addType} onChange={(e) => setAddType(e.target.value as WidgetType)}>
                {WIDGET_TYPES.map((t) => <option key={t} value={t}>{WIDGET_CATALOG[t].label}</option>)}
              </select>
              <button className="btn" onClick={add}>Add</button>
            </div>
          )}
        </div>

        <div className="card min-w-0">
          <div className="mb-3 flex items-center gap-2">
            {(['mobile', 'tablet', 'desktop'] as Breakpoint[]).map((b) => (
              <button key={b} className={bp === b ? 'btn' : 'btn-ghost'} onClick={() => setBp(b)}>{b}</button>
            ))}
            <span className="text-xs text-slate-500">{previewWidth}px</span>
          </div>
          <div className="overflow-x-auto rounded-lg bg-slate-200 p-3 dark:bg-slate-900">
            <div className="mx-auto space-y-3 p-3" style={{ width: previewWidth, maxWidth: '100%', background: screen.background || theme.background, fontFamily: theme.fontFamily === 'System' ? undefined : theme.fontFamily }}>
              {widgets.filter((w) => w.visible).map((w) => (
                <div key={w.id} onClick={() => setSel(w.id)} className={`cursor-pointer ${sel === w.id ? 'outline outline-2 outline-offset-2 outline-indigo-500' : ''}`}>
                  <AnimatedPreview w={w.type === 'form' ? { ...w, props: { ...w.props, form: forms.find((f) => f.key === w.props.formKey) } } as any : w} theme={theme} bp={bp} replayKey={plays[w.id]} />
                </div>
              ))}
              {widgets.length === 0 && <p className="py-10 text-center text-sm text-slate-500">Add a widget to start.</p>}
            </div>
          </div>
        </div>

        <div className="card space-y-3">
          {!current && <p className="text-sm text-slate-500">Select a widget to edit.</p>}
          {current && entry && (
            <>
              <div><label className="label">Widget name (admin only)</label><input className="input" value={current.name ?? ''} onChange={(e) => patchLocal({ name: e.target.value })} /></div>
              <div className="flex flex-wrap gap-1">
                {(['content', 'style', 'responsive', ...(runtime.features.scheduling ? ['schedule'] : []), ...(site.languages.length > 1 ? ['translate'] : []), ...(runtime.features.animations ? ['animation'] : []), ...(entry.supportsData && runtime.features.dataSources ? ['data'] : [])] as Tab[]).map((t) => (
                  <button key={t} className={tab === t ? 'btn' : 'btn-ghost'} onClick={() => setTab(t)}>{t}</button>
                ))}
              </div>
              {tab === 'content' && <Form fields={entry.fields.filter((f) => !KEYS.includes(f.name))} values={current.props} onChange={(props) => patchLocal({ props })} />}
              {tab === 'schedule' && (
                <div className="space-y-3 text-sm">
                  <p className="text-slate-500">Show this section only between these times (your local time). Leave empty for no limit. Visitors see changes within about 30 seconds.</p>
                  <div><label className="label">Show from</label><input className="input" type="datetime-local" value={toLocalInput(current.startAt)} onChange={(e) => patchLocal({ startAt: fromLocalInput(e.target.value) })} /></div>
                  <div><label className="label">Hide after</label><input className="input" type="datetime-local" value={toLocalInput(current.endAt)} onChange={(e) => patchLocal({ endAt: fromLocalInput(e.target.value) })} /></div>
                  {(current.startAt || current.endAt) && <button className="btn-ghost" onClick={() => patchLocal({ startAt: null, endAt: null })}>Clear schedule</button>}
                </div>
              )}
              {tab === 'translate' && (
                <div className="space-y-3">
                  <select className="input" value={lang} onChange={(e) => setLang(e.target.value)}>
                    {site.languages.filter((l) => l !== site.defaultLanguage).map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l] ?? l}</option>)}
                  </select>
                  <p className="text-xs text-slate-500">Anything left empty uses the {LANGUAGE_NAMES[site.defaultLanguage] ?? site.defaultLanguage} text.</p>
                  {lang && <Form fields={contentFields(current.type)} values={current.translations?.[lang] ?? {}} onChange={(v) => patchLocal({ translations: { ...(current.translations ?? {}), [lang]: v } })} />}
                </div>
              )}
              {tab === 'animation' && (
                <AnimationForm
                  type={current.type} site={runtime.animations} value={current.style?.animation ?? {}}
                  onChange={(animation) => { const { animation: _old, ...rest } = current.style ?? {}; patchLocal({ style: Object.keys(animation).length ? { ...rest, animation } : rest }); }}
                  onPlay={() => setPlays((x) => ({ ...x, [current.id]: (x[current.id] ?? 0) + 1 }))}
                />
              )}
              {tab === 'style' && <Form fields={STYLE_FIELDS} values={current.style} onChange={(style) => patchLocal({ style })} />}
              {tab === 'responsive' && (
                <div className="space-y-3 text-sm">
                  {(['mobile', 'tablet', 'desktop'] as Breakpoint[]).map((b) => (
                    <div key={b} className="rounded-lg border border-slate-200 p-2 dark:border-slate-700">
                      <div className="mb-1 font-medium capitalize">{b}</div>
                      <label className="flex items-center gap-2"><input type="checkbox" checked={resp[b]?.visible !== false} onChange={(e) => setResp(b, 'visible', e.target.checked)} /> Visible</label>
                      <div className="mt-2 grid grid-cols-2 gap-2">
                        <div><label className="label">Height override</label><input className="input" type="number" value={resp[b]?.height ?? ''} onChange={(e) => setResp(b, 'height', e.target.value === '' ? undefined : Number(e.target.value))} /></div>
                        {current.type === 'grid' && <div><label className="label">Columns</label><input className="input" type="number" value={resp[b]?.columns ?? ''} onChange={(e) => setResp(b, 'columns', e.target.value === '' ? undefined : Number(e.target.value))} /></div>}
                      </div>
                    </div>
                  ))}
                </div>
              )}
              {tab === 'data' && (
                <div className="space-y-3">
                  <div>
                    <label className="label">Data source (dynamic API)</label>
                    <select className="input" value={current.dataSourceId ?? ''} onChange={(e) => patchLocal({ dataSourceId: e.target.value || null })}>
                      <option value="">None (use items from Content tab)</option>
                      {sources.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}
                    </select>
                  </div>
                  <Form fields={entry.fields.filter((f) => KEYS.includes(f.name))} values={current.props} onChange={(props) => patchLocal({ props })} />
                </div>
              )}
              <button className="btn w-full" onClick={saveWidget}>Save widget</button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
