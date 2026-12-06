'use client';
import { AnimationSettings, CAROUSEL_TRANSITIONS, EASINGS, ENTRANCES, HOVER_EFFECTS, LOOP_EFFECTS, TEXT_EFFECTS, WidgetAnimation, resolveAnimation } from '@cms/shared';

const LABEL: Record<string, string> = {
  none: 'None', fade: 'Fade in', slideUp: 'Slide up', slideDown: 'Slide down', slideLeft: 'Slide from the left', slideRight: 'Slide from the right',
  zoomIn: 'Zoom in', zoomOut: 'Zoom out', flip: 'Flip', rotate: 'Rotate', bounce: 'Bounce', blur: 'Blur in',
  lift: 'Lift', zoom: 'Zoom', glow: 'Glow', brighten: 'Brighten', tilt: 'Tilt', pulse: 'Pulse', float: 'Float', shake: 'Shake', wiggle: 'Wiggle',
  ease: 'Smooth', easeOut: 'Soft landing', easeInOut: 'Ease in and out', spring: 'Springy', linear: 'Constant',
  slide: 'Slide', typewriter: 'Typewriter', countUp: 'Count up',
};
export const choiceLabel = (v: string) => LABEL[v] ?? v;

const STAGGER_TYPES = ['grid', 'list', 'features', 'testimonials', 'pricing', 'gallery', 'cardRail', 'chips', 'stats'];
const PARALLAX_TYPES = ['banner', 'hero', 'image'];
const TEXT_TYPES = ['text', 'hero', 'stats'];

/** Per-section animation overrides. Anything left on "Site default" follows the Animations screen. */
export default function AnimationForm({ value, onChange, type, site, onPlay }: {
  value: WidgetAnimation; onChange: (v: WidgetAnimation) => void; type: string; site: AnimationSettings; onPlay: () => void;
}) {
  const d = resolveAnimation(undefined, site, type);
  const set = (patch: Partial<WidgetAnimation>) => {
    const next = { ...value, ...patch } as Record<string, unknown>;
    for (const k of Object.keys(next)) if (next[k] === undefined || next[k] === '') delete next[k];
    onChange(next as WidgetAnimation);
  };
  const select = (label: string, key: keyof WidgetAnimation, options: readonly string[], def: string) => (
    <div><label className="label">{label}</label>
      <select className="input" value={(value[key] as string) ?? ''} onChange={(e) => set({ [key]: e.target.value || undefined } as any)}>
        <option value="">Site default ({choiceLabel(def)})</option>
        {options.map((o) => <option key={o} value={o}>{choiceLabel(o)}</option>)}
      </select></div>
  );
  const number = (label: string, key: 'duration' | 'delay' | 'distance' | 'parallax', def: number, unit: string, max: number) => (
    <div><label className="label">{label}</label>
      <input className="input" type="number" min={0} max={max} placeholder={`${def}${unit} (site default)`} value={(value[key] as number) ?? ''} onChange={(e) => set({ [key]: e.target.value === '' ? undefined : Number(e.target.value) } as any)} /></div>
  );
  const yesNo = (label: string, key: 'once' | 'stagger', def: boolean) => (
    <div><label className="label">{label}</label>
      <select className="input" value={value[key] === undefined ? '' : value[key] ? 'y' : 'n'} onChange={(e) => set({ [key]: e.target.value === '' ? undefined : e.target.value === 'y' } as any)}>
        <option value="">Default ({def ? 'yes' : 'no'})</option><option value="y">Yes</option><option value="n">No</option>
      </select></div>
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        <button type="button" className="btn" onClick={onPlay}>▶ Play</button>
        <button type="button" className="btn-ghost" disabled={!Object.keys(value).length} onClick={() => onChange({})}>Use site defaults</button>
        <span className="text-xs text-slate-500">The preview stays still until you press Play.</span>
      </div>

      <fieldset className="space-y-3"><legend className="text-xs font-semibold uppercase text-slate-500">When it appears</legend>
        {select('Effect', 'entrance', ENTRANCES, d.entrance)}
        <div className="grid grid-cols-2 gap-3">
          {number('Duration', 'duration', d.durationMs, ' ms', 4000)}
          {number('Delay', 'delay', d.delayMs, ' ms', 5000)}
          {number('Distance', 'distance', d.distance, ' px', 300)}
          {select('Feel', 'easing', EASINGS, d.easing)}
        </div>
        {yesNo('Only the first time it appears', 'once', true)}
        {STAGGER_TYPES.includes(type) && yesNo('Items appear one after another', 'stagger', d.stagger)}
      </fieldset>

      <fieldset className="space-y-3"><legend className="text-xs font-semibold uppercase text-slate-500">Hover, press and attention</legend>
        {select('Hover effect (cards, buttons, images)', 'hover', HOVER_EFFECTS, d.hover)}
        {select('Keeps moving', 'loop', LOOP_EFFECTS, 'none')}
      </fieldset>

      {(PARALLAX_TYPES.includes(type) || TEXT_TYPES.includes(type) || type === 'carousel') && (
        <fieldset className="space-y-3"><legend className="text-xs font-semibold uppercase text-slate-500">Scroll and text</legend>
          {PARALLAX_TYPES.includes(type) && number('Parallax strength (0 = off, up to 100)', 'parallax', d.parallax, '', 100)}
          {TEXT_TYPES.includes(type) && select('Text effect', 'textEffect', TEXT_EFFECTS, d.textEffect)}
          {type === 'carousel' && select('Slide transition', 'transition', CAROUSEL_TRANSITIONS, d.transition)}
        </fieldset>
      )}
    </div>
  );
}
