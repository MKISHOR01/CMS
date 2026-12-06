'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import {
  ANIMATION_PRESETS, AnimationSettings, CAROUSEL_TRANSITIONS, DEFAULT_THEME, EASINGS, EASING_CSS, ENTRANCES, HOVER_EFFECTS, PAGE_TRANSITIONS,
  PublicWidget, Theme, resolveAnimation,
} from '@cms/shared';
import { api } from '@/lib/api';
import { useRuntime } from '@/lib/auth';
import { adminHref } from '@/lib/paths';
import Anim from '@/components/Anim';
import { choiceLabel } from '@/components/AnimationForm';
import { CountUp, Typewriter } from '@/components/TextFx';
import WidgetPreview from '@/components/WidgetPreview';

const sameSettings = (a: AnimationSettings, b: AnimationSettings) => JSON.stringify(a) === JSON.stringify(b);

export default function AnimationsPage() {
  const { animations, features, refresh } = useRuntime();
  const [draft, setDraft] = useState<AnimationSettings>(animations);
  const [theme, setTheme] = useState<Theme>(DEFAULT_THEME);
  const [play, setPlay] = useState(1);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  useEffect(() => { api('/settings/theme').then(setTheme).catch(() => undefined); }, []);
  // every change replays the preview so the effect of the edit is visible at once
  const edit = (patch: Partial<AnimationSettings>) => { setDraft((d) => ({ ...d, ...patch })); setPlay((n) => n + 1); };
  const dirty = !sameSettings(draft, animations);

  async function save() {
    try { await api('/settings/animations', { method: 'PUT', body: draft }); await refresh(); setMsg({ t: 'Saved. Visitors see it within about 15 seconds.', ok: true }); }
    catch (e: any) { setMsg({ t: e.message, ok: false }); }
    setTimeout(() => setMsg(null), 6000);
  }

  const r = resolveAnimation(undefined, draft, 'grid');
  const carousel: PublicWidget = { id: 'demo', type: 'carousel', style: { height: 130 }, responsive: {}, props: { autoplay: true, intervalMs: 2200, showDots: true, items: [
    { title: 'First slide', subtitle: 'Watch the transition' }, { title: 'Second slide' }, { title: 'Third slide' }] } };
  const select = (label: string, key: keyof AnimationSettings, options: readonly string[]) => (
    <div><label className="label">{label}</label>
      <select className="input" value={draft[key] as string} onChange={(e) => edit({ [key]: e.target.value } as any)}>{options.map((o) => <option key={o} value={o}>{choiceLabel(o)}</option>)}</select></div>
  );
  const number = (label: string, key: keyof AnimationSettings, min: number, max: number, step = 1, unit = '') => (
    <div><label className="label">{label}: <b>{draft[key] as number}{unit}</b></label>
      <input type="range" className="w-full accent-indigo-600" min={min} max={max} step={step} value={draft[key] as number} onChange={(e) => edit({ [key]: Number(e.target.value) } as any)} /></div>
  );

  return (
    <div className="max-w-6xl space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h1 className="text-2xl font-semibold">Animations</h1>
          <p className="text-sm text-slate-500">Site-wide defaults for the website and the mobile app. Any section can override them in its own Animation tab.</p>
        </div>
        <div className="flex items-center gap-2">
          {msg && <span className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</span>}
          <button className="btn-ghost" disabled={!dirty} onClick={() => { setDraft(animations); setPlay((n) => n + 1); }}>Undo changes</button>
          <button className="btn" disabled={!dirty} onClick={save}>Save</button>
        </div>
      </div>

      {!features.animations && (
        <div className="card border-amber-400 text-sm">
          Animations are switched <b>off</b> for the whole site, so visitors currently see no motion. Your settings are kept. <Link className="underline" href={adminHref('/features')}>Turn them on in Features & keys</Link>.
        </div>
      )}

      <div className="card space-y-2">
        <div className="text-sm font-medium">Start from a preset</div>
        <div className="flex flex-wrap gap-2">
          {(Object.entries(ANIMATION_PRESETS) as [string, (typeof ANIMATION_PRESETS)['off']][]).map(([k, p]) => (
            <button key={k} className={sameSettings(draft, { ...p.settings, speed: draft.speed }) ? 'btn' : 'btn-ghost'} title={p.description} onClick={() => edit({ ...p.settings, speed: draft.speed })}>{p.label}</button>
          ))}
        </div>
        <p className="text-xs text-slate-500">Presets keep your speed setting. You can fine-tune everything below afterwards.</p>
      </div>

      <div className="grid gap-5 lg:grid-cols-[360px_minmax(0,1fr)]">
        <div className="card space-y-4">
          {number('Overall speed', 'speed', 0.25, 3, 0.05, '×')}
          <p className="-mt-2 text-xs text-slate-400">Faster or slower for every effect at once. 1× is normal.</p>
          <div className="text-xs font-semibold uppercase text-slate-500">Sections appearing</div>
          {select('Default effect', 'entrance', ENTRANCES)}
          {number('Duration', 'duration', 100, 2500, 50, ' ms')}
          {number('Delay', 'delay', 0, 2000, 50, ' ms')}
          {number('Travel distance', 'distance', 0, 120, 4, ' px')}
          {select('Feel', 'easing', EASINGS)}
          {number('Gap between items', 'staggerMs', 0, 300, 10, ' ms')}
          <div className="text-xs font-semibold uppercase text-slate-500">Interaction and movement</div>
          {select('Hover effect', 'hover', HOVER_EFFECTS)}
          {select('Moving between pages (website)', 'pageTransition', PAGE_TRANSITIONS)}
          {select('Carousel slide transition', 'carouselTransition', CAROUSEL_TRANSITIONS)}
          {number('Image parallax (0 = off)', 'parallax', 0, 100, 5)}
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.countUp} onChange={(e) => edit({ countUp: e.target.checked })} /> Numbers in Stats count up</label>
          <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={draft.typewriter} onChange={(e) => edit({ typewriter: e.target.checked })} /> Hero headings type themselves out</label>
          <p className="rounded-lg bg-slate-50 p-2 text-xs text-slate-500 dark:bg-slate-900">
            Visitors who turned on "reduce motion" on their phone or computer never see any of this. That always wins and cannot be changed here.
          </p>
        </div>

        <div className="card space-y-4" style={{ background: theme.background }}>
          <div className="flex items-center justify-between">
            <div className="text-xs font-semibold uppercase text-slate-500">Live preview</div>
            <button className="btn" onClick={() => setPlay((n) => n + 1)}>▶ Replay</button>
          </div>

          <Anim r={r} preview replayKey={play} parallax={false}>
            <div className="grid grid-cols-3 gap-3">
              {['Fast', 'Secure', 'Flexible'].map((t, i) => (
                <div key={t} className="cms-card cms-st" style={{ '--i': i, background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 14, color: theme.text } as React.CSSProperties}>
                  <div style={{ fontSize: 24 }}>{['🚀', '🔒', '🎨'][i]}</div><b>{t}</b>
                  <div style={{ fontSize: 12, color: theme.mutedText }}>Hover me</div>
                </div>
              ))}
            </div>
          </Anim>

          <div className="grid grid-cols-3 gap-3 text-center" style={{ color: theme.text }}>
            <div><div style={{ fontSize: 28, fontWeight: 800, color: theme.primary }}>{draft.countUp ? <CountUp key={play} text="10,000+" /> : '10,000+'}</div><div style={{ fontSize: 12 }}>Users</div></div>
            <div><div style={{ fontSize: 28, fontWeight: 800, color: theme.primary }}>{draft.countUp ? <CountUp key={play} text="99%" /> : '99%'}</div><div style={{ fontSize: 12 }}>Uptime</div></div>
            <div><span className="cms-btn" style={{ display: 'inline-block', background: theme.primary, color: '#fff', padding: '8px 16px', borderRadius: theme.radius, fontWeight: 600 }}>Button</span></div>
          </div>

          <div style={{ color: theme.text, fontSize: 24, fontWeight: 800 }}>
            {draft.typewriter ? <Typewriter key={play} text="Headings can type themselves." /> : 'Headings can type themselves.'}
          </div>

          <WidgetPreview w={carousel} theme={theme} bp="desktop" fx={{ transition: draft.carouselTransition, ms: Math.round(600 / draft.speed), ease: EASING_CSS[draft.easing] }} />
          <p className="text-xs text-slate-500">Parallax and page transitions only show on the live website. Everything else above is what visitors will see.</p>
        </div>
      </div>
    </div>
  );
}
