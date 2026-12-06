/**
 * Animation vocabulary shared by the API (validation), website, dashboard and mobile app.
 * Site-wide defaults live in the "animations" setting (super admin). A section can override any of them
 * in `style.animation`. Anything not set on the section inherits the site default.
 * The visitor's "reduce motion" preference always wins on every platform and cannot be switched off.
 */

export const ENTRANCES = ['none', 'fade', 'slideUp', 'slideDown', 'slideLeft', 'slideRight', 'zoomIn', 'zoomOut', 'flip', 'rotate', 'bounce', 'blur'] as const;
export const HOVER_EFFECTS = ['none', 'lift', 'zoom', 'glow', 'brighten', 'tilt'] as const;
export const LOOP_EFFECTS = ['none', 'pulse', 'float', 'shake', 'wiggle', 'glow'] as const;
export const EASINGS = ['ease', 'easeOut', 'easeInOut', 'spring', 'linear'] as const;
export const CAROUSEL_TRANSITIONS = ['slide', 'fade', 'zoom', 'flip'] as const;
export const PAGE_TRANSITIONS = ['none', 'fade', 'slideUp'] as const;
export const TEXT_EFFECTS = ['none', 'typewriter', 'countUp'] as const;

export type Entrance = (typeof ENTRANCES)[number];
export type HoverEffect = (typeof HOVER_EFFECTS)[number];
export type LoopEffect = (typeof LOOP_EFFECTS)[number];
export type Easing = (typeof EASINGS)[number];
export type CarouselTransition = (typeof CAROUSEL_TRANSITIONS)[number];
export type PageTransition = (typeof PAGE_TRANSITIONS)[number];
export type TextEffect = (typeof TEXT_EFFECTS)[number];

export const EASING_CSS: Record<Easing, string> = {
  ease: 'ease', easeOut: 'cubic-bezier(.16,1,.3,1)', easeInOut: 'cubic-bezier(.65,0,.35,1)', spring: 'cubic-bezier(.34,1.56,.64,1)', linear: 'linear',
};

/** Per-section overrides (stored in the widget's style). Every field is optional: missing = use the site default. */
export interface WidgetAnimation {
  entrance?: Entrance; duration?: number; delay?: number; distance?: number; easing?: Easing;
  /** true (default): animate the first time it scrolls into view. false: replay every time. */
  once?: boolean;
  /** Animate the items of a grid/list one after another instead of the whole block at once. */
  stagger?: boolean;
  hover?: HoverEffect; loop?: LoopEffect;
  /** 0 = off, up to 100. Image moves slower than the page. */
  parallax?: number;
  textEffect?: TextEffect;
  /** Carousel only. */
  transition?: CarouselTransition;
}

/** Site-wide defaults (super admin). */
export interface AnimationSettings {
  /** Multiplies speed: 2 = twice as fast, 0.5 = twice as slow. */
  speed: number;
  entrance: Entrance; duration: number; delay: number; distance: number; easing: Easing; staggerMs: number;
  hover: HoverEffect; pageTransition: PageTransition; carouselTransition: CarouselTransition;
  /** Default parallax strength for image sections (0 = off). */
  parallax: number;
  /** Numbers in Stats count up when they appear. */
  countUp: boolean;
  /** Hero headings type themselves out. */
  typewriter: boolean;
}

export const DEFAULT_ANIMATION_SETTINGS: AnimationSettings = {
  speed: 1, entrance: 'slideUp', duration: 600, delay: 0, distance: 24, easing: 'easeOut', staggerMs: 80,
  hover: 'lift', pageTransition: 'fade', carouselTransition: 'slide', parallax: 0, countUp: true, typewriter: false,
};

export const ANIMATION_PRESETS: Record<'off' | 'subtle' | 'normal' | 'expressive', { label: string; description: string; settings: AnimationSettings }> = {
  off: { label: 'Off', description: 'No motion at all, except the carousel slide.', settings: { ...DEFAULT_ANIMATION_SETTINGS, entrance: 'none', hover: 'none', pageTransition: 'none', parallax: 0, countUp: false, typewriter: false } },
  subtle: { label: 'Subtle', description: 'Gentle fades. Professional and quiet.', settings: { ...DEFAULT_ANIMATION_SETTINGS, entrance: 'fade', duration: 450, distance: 12, staggerMs: 50, hover: 'brighten', pageTransition: 'fade', parallax: 0, countUp: true, typewriter: false } },
  normal: { label: 'Normal', description: 'Sections slide up as they appear.', settings: { ...DEFAULT_ANIMATION_SETTINGS } },
  expressive: { label: 'Expressive', description: 'Bigger movement, parallax and typing. Lively and playful.', settings: { ...DEFAULT_ANIMATION_SETTINGS, entrance: 'zoomIn', duration: 800, distance: 48, easing: 'spring', staggerMs: 120, hover: 'tilt', pageTransition: 'slideUp', carouselTransition: 'zoom', parallax: 40, countUp: true, typewriter: true } },
};

/** Sections that animate their items one by one by default. */
const STAGGER_TYPES = ['grid', 'list', 'features', 'testimonials', 'pricing', 'gallery', 'cardRail', 'chips', 'stats'];
/** Sections with a background/main image that can use parallax. */
const PARALLAX_TYPES = ['banner', 'hero', 'image', 'mediaText'];
/** Sections that never animate by default. */
const STILL_TYPES = ['spacer', 'divider'];

export interface ResolvedAnimation {
  entrance: Entrance; durationMs: number; delayMs: number; distance: number; easing: Easing; once: boolean;
  stagger: boolean; staggerMs: number; hover: HoverEffect; loop: LoopEffect; parallax: number; textEffect: TextEffect; transition: CarouselTransition;
}

const clamp = (n: number, lo: number, hi: number) => Math.min(hi, Math.max(lo, n));

/** Combines a section's own settings with the site defaults. `speed` is applied to every time value. */
export function resolveAnimation(own: WidgetAnimation | undefined | null, site: AnimationSettings, type: string): ResolvedAnimation {
  const a = own ?? {};
  const speed = clamp(site.speed || 1, 0.25, 3);
  const still = STILL_TYPES.includes(type);
  return {
    entrance: a.entrance ?? (still ? 'none' : site.entrance),
    durationMs: Math.round((a.duration ?? site.duration) / speed),
    delayMs: Math.round((a.delay ?? site.delay) / speed),
    distance: a.distance ?? site.distance,
    easing: a.easing ?? site.easing,
    once: a.once ?? true,
    stagger: a.stagger ?? STAGGER_TYPES.includes(type),
    staggerMs: Math.round(site.staggerMs / speed),
    hover: a.hover ?? site.hover,
    loop: a.loop ?? 'none',
    parallax: a.parallax ?? (PARALLAX_TYPES.includes(type) ? site.parallax : 0),
    textEffect: a.textEffect ?? (type === 'stats' && site.countUp ? 'countUp' : type === 'hero' && site.typewriter ? 'typewriter' : 'none'),
    transition: a.transition ?? site.carouselTransition,
  };
}

/* ---------- validation (used by the API; messages are shown to the super admin) ---------- */
const inList = (list: readonly string[], v: unknown) => typeof v === 'string' && list.includes(v);
function num(v: unknown, label: string, lo: number, hi: number, errors: string[]): number | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  if (typeof v !== 'number' || !Number.isFinite(v) || v < lo || v > hi) { errors.push(`${label} must be a number from ${lo} to ${hi}`); return undefined; }
  return v;
}

export function sanitizeAnimation(input: unknown): { value: WidgetAnimation; errors: string[] } {
  const errors: string[] = []; const out: WidgetAnimation = {};
  if (input === undefined || input === null) return { value: out, errors };
  if (typeof input !== 'object' || Array.isArray(input)) return { value: out, errors: ['animation must be an object'] };
  const i = input as Record<string, unknown>;
  const pick = <T extends string>(k: string, list: readonly T[], label: string): T | undefined => {
    if (i[k] === undefined || i[k] === null || i[k] === '') return undefined;
    if (!inList(list, i[k])) { errors.push(`${label} is not a valid choice`); return undefined; }
    return i[k] as T;
  };
  const e = pick('entrance', ENTRANCES, 'Entrance'); if (e) out.entrance = e;
  const h = pick('hover', HOVER_EFFECTS, 'Hover'); if (h) out.hover = h;
  const l = pick('loop', LOOP_EFFECTS, 'Loop'); if (l) out.loop = l;
  const ea = pick('easing', EASINGS, 'Easing'); if (ea) out.easing = ea;
  const t = pick('transition', CAROUSEL_TRANSITIONS, 'Carousel transition'); if (t) out.transition = t;
  const te = pick('textEffect', TEXT_EFFECTS, 'Text effect'); if (te) out.textEffect = te;
  const d = num(i.duration, 'Duration', 100, 4000, errors); if (d !== undefined) out.duration = d;
  const dl = num(i.delay, 'Delay', 0, 5000, errors); if (dl !== undefined) out.delay = dl;
  const di = num(i.distance, 'Distance', 0, 300, errors); if (di !== undefined) out.distance = di;
  const p = num(i.parallax, 'Parallax', 0, 100, errors); if (p !== undefined) out.parallax = p;
  for (const k of ['once', 'stagger'] as const) if (typeof i[k] === 'boolean') out[k] = i[k] as boolean;
  return { value: out, errors };
}

export function sanitizeAnimationSettings(input: unknown): { value: AnimationSettings; errors: string[] } {
  const errors: string[] = [];
  const base = DEFAULT_ANIMATION_SETTINGS;
  if (!input || typeof input !== 'object' || Array.isArray(input)) return { value: { ...base }, errors: ['settings must be an object'] };
  const i = input as Record<string, unknown>;
  const pick = <T extends string>(k: string, list: readonly T[], label: string, fallback: T): T => {
    if (i[k] === undefined) return fallback;
    if (!inList(list, i[k])) { errors.push(`${label} is not a valid choice`); return fallback; }
    return i[k] as T;
  };
  const n = (k: keyof AnimationSettings, label: string, lo: number, hi: number) => num(i[k], label, lo, hi, errors) ?? (base[k] as number);
  const bool = (k: 'countUp' | 'typewriter') => (typeof i[k] === 'boolean' ? (i[k] as boolean) : base[k]);
  const value: AnimationSettings = {
    speed: n('speed', 'Speed', 0.25, 3), entrance: pick('entrance', ENTRANCES, 'Entrance', base.entrance), duration: n('duration', 'Duration', 100, 4000),
    delay: n('delay', 'Delay', 0, 5000), distance: n('distance', 'Distance', 0, 300), easing: pick('easing', EASINGS, 'Easing', base.easing),
    staggerMs: n('staggerMs', 'Stagger gap', 0, 500), hover: pick('hover', HOVER_EFFECTS, 'Hover', base.hover),
    pageTransition: pick('pageTransition', PAGE_TRANSITIONS, 'Page transition', base.pageTransition),
    carouselTransition: pick('carouselTransition', CAROUSEL_TRANSITIONS, 'Carousel transition', base.carouselTransition),
    parallax: n('parallax', 'Parallax', 0, 100), countUp: bool('countUp'), typewriter: bool('typewriter'),
  };
  return { value, errors };
}

/* ---------- count-up numbers ("10k+", "$1,250.50", "99%") ---------- */
export interface CountParts { prefix: string; value: number; decimals: number; comma: boolean; suffix: string }
export function parseCount(text: string): CountParts | null {
  const m = String(text).match(/^(\D*?)(\d{1,3}(?:,\d{3})+|\d+)(\.\d+)?(.*)$/s);
  if (!m) return null;
  const value = Number(m[2].replace(/,/g, '') + (m[3] ?? ''));
  return Number.isFinite(value) ? { prefix: m[1], value, decimals: m[3] ? m[3].length - 1 : 0, comma: m[2].includes(','), suffix: m[4] } : null;
}
export function formatCount(n: number, p: CountParts): string {
  const fixed = n.toFixed(p.decimals);
  const [i, d] = fixed.split('.');
  const int = p.comma ? i.replace(/\B(?=(\d{3})+(?!\d))/g, ',') : i;
  return `${p.prefix}${int}${d ? `.${d}` : ''}${p.suffix}`;
}
