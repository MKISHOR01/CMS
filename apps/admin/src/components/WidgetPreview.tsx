'use client';
import { CSSProperties, ReactElement, ReactNode, cloneElement, isValidElement, useEffect, useRef, useState } from 'react';
import { Breakpoint, CarouselTransition, isVisibleAt, PublicWidget, Theme } from '@cms/shared';
import { resolveHref, safeUrl, videoEmbed } from '@/lib/links';
import FormWidget from './FormWidget';
import Pic from './Pic';
import LottieBox from './LottieBox';
import RestaurantCard from './shop/RestaurantCard';
import RecordCard from './RecordCard';
import ServiceCard from './ServiceCard';
import ProductCard from './ProductCard';
import { CountUp, Typewriter } from './TextFx';
import { api } from '@/lib/api';

const adminLookup = (key: string) => api<string[]>(`/master/lookup/${encodeURIComponent(key)}`);

const BPS: Breakpoint[] = ['mobile', 'tablet', 'desktop'];
const SUFFIX: Record<Breakpoint, string> = { mobile: 'm', tablet: 't', desktop: 'd' };

/** Motion settings for ONE section, already resolved from site defaults + the section's own overrides. */
export interface Fx { countUp?: boolean; typewriter?: boolean; transition?: CarouselTransition; ms?: number; ease?: string }

interface Props {
  w: PublicWidget;
  theme: Theme;
  /**
   * 'mobile' | 'tablet' | 'desktop': forced breakpoint (admin editor preview).
   * 'auto': real website; responsiveness comes from CSS media queries (see globals.css).
   */
  bp: Breakpoint | 'auto';
  /** Public site: render actions as links. */
  site?: boolean;
  homeKey?: string;
  fx?: Fx;
}

/** One renderer for the admin preview and the public website. Keep in sync with apps/mobile/src/widgets.tsx. */
export default function WidgetPreview({ w, theme, bp, site, homeKey, fx }: Props) {
  const p = w.props ?? {};
  const s = w.style ?? {};
  const auto = bp === 'auto';
  if (!auto && !isVisibleAt(w.responsive, bp)) return null;

  const rule = auto ? {} : w.responsive?.[bp] ?? {};
  const defaultHeight = w.type === 'carousel' ? 180 : undefined;
  const heightFor = (b: Breakpoint) => w.responsive?.[b]?.height ?? s.height ?? defaultHeight;
  // phones default to at most 2 columns unless the editor sets columns for mobile explicitly
  const colsFor = (b: Breakpoint) => w.responsive?.[b]?.columns ?? (b === 'mobile' ? Math.min(p.columns ?? 2, 2) : p.columns ?? 2);

  // CSS variables carry per-breakpoint values on the real site.
  const vars: Record<string, string | number> = {};
  if (auto) for (const b of BPS) {
    const h = heightFor(b);
    vars[`--h-${SUFFIX[b]}`] = h != null ? `${h}px` : 'auto';
    vars[`--c-${SUFFIX[b]}`] = colsFor(b);
  }
  const visClass = auto ? BPS.filter((b) => !isVisibleAt(w.responsive, b)).map((b) => `hide-${SUFFIX[b]}`).join(' ') : '';

  const box: CSSProperties = {
    background: s.backgroundColor, color: s.textColor, padding: s.padding, margin: s.margin,
    borderRadius: s.borderRadius, overflow: 'hidden', ...(vars as CSSProperties),
    ...(auto ? {} : { height: rule.height ?? s.height }),
  };
  const boxClass = auto ? 'w-box' : '';

  const href = (type?: string, value?: string) => (site ? resolveHref(type, value, homeKey) : null);
  const link = (node: ReactNode, type?: string, value?: string, style?: CSSProperties) => {
    const h = href(type, value);
    return h ? <a href={h} data-track="" style={{ display: 'block', color: 'inherit', textDecoration: 'none', ...style }}>{node}</a> : node;
  };

  const btn = (label: string, variant = 'primary') => (
    <span className="cms-btn" style={{
      display: 'inline-block', padding: '8px 16px', borderRadius: theme.radius, fontWeight: 600,
      background: variant === 'primary' ? theme.primary : variant === 'secondary' ? theme.secondary : 'transparent',
      color: variant === 'outline' ? theme.primary : '#fff', border: variant === 'outline' ? `1px solid ${theme.primary}` : 'none',
    }}>{label}</span>
  );

  /** Responsive column grid; columns come from props.columns with per-breakpoint overrides. */
  /** Marks each child so staggered entrances can delay them one after another. */
  const staggered = (children: ReactNode) => (Array.isArray(children) ? children : [children]).map((c, i) =>
    isValidElement(c) ? cloneElement(c as ReactElement<any>, { className: [(c as ReactElement<any>).props.className, 'cms-st'].filter(Boolean).join(' '), style: { ...(c as ReactElement<any>).props.style, '--i': i } }) : c);
  const columns = (children: ReactNode, gap = theme.spacing) => (
    <div className={auto ? 'w-grid' : ''} style={{
      ...box, height: undefined, display: 'grid', gap,
      ...(auto ? {} : { gridTemplateColumns: `repeat(${colsFor(bp as Breakpoint)}, minmax(0,1fr))` }),
    }}>{staggered(children)}</div>
  );
  const card: CSSProperties = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16, color: theme.text };
  const heading = p.heading ? <h2 style={{ fontWeight: 700, margin: '0 0 8px', fontSize: 22, color: s.textColor ?? theme.text }}>{p.heading}</h2> : null;
  const withHeading = (node: ReactNode) => heading ? <div>{heading}{node}</div> : <>{node}</>;
  const items: any[] = p.items ?? [];

  const content = (() => {
    switch (w.type) {
      case 'banner':
        return link(
          <div className={boxClass} style={{ ...box, position: 'relative', minHeight: 120, background: s.backgroundColor ?? theme.surface }}>
            {p.image && <Pic eager className="cms-px" src={p.image} alt={p.title ?? ''} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
            <div style={{ position: 'relative', padding: theme.spacing * 1.5, color: s.textColor ?? (p.image ? '#fff' : theme.text), textShadow: p.image ? '0 1px 4px #0008' : undefined }}>
              <div style={{ fontSize: 22, fontWeight: 700 }}>{p.title}</div>
              <div>{p.subtitle}</div>
              {p.buttonLabel && <div style={{ marginTop: 8 }}>{btn(p.buttonLabel)}</div>}
            </div>
          </div>, p.actionType, p.actionValue);
      case 'carousel':
        return <Carousel items={p.items ?? []} p={p} box={box} boxClass={boxClass} theme={theme} href={href} transition={fx?.transition} ms={fx?.ms} ease={fx?.ease} />;
      case 'text': {
        const size = ({ heading: 26, subheading: 20, body: 15, caption: 12 } as Record<string, number>)[p.variant as string] ?? 15;
        const Tag = p.variant === 'heading' ? 'h1' : p.variant === 'subheading' ? 'h2' : 'p';
        return <Tag style={{ ...box, margin: s.margin ?? 0, fontSize: size, fontWeight: p.variant === 'heading' || p.variant === 'subheading' ? 700 : 400, textAlign: p.align, color: s.textColor ?? (p.variant === 'caption' ? theme.mutedText : theme.text), whiteSpace: 'pre-wrap' }}>{fx?.typewriter && p.text ? <Typewriter text={String(p.text)} /> : p.text}</Tag>;
      }
      case 'image':
        return link(
          <div className={boxClass} style={box}>{p.src ? <Pic className="cms-px" src={p.src} alt="" style={{ display: 'block', width: '100%', height: '100%', objectFit: p.fit ?? 'cover' }} /> : <Empty />}</div>,
          p.actionType, p.actionValue);
      case 'button':
        return link(<div style={box}>{btn(p.label, p.variant)}</div>, p.actionType, p.actionValue, { width: 'fit-content' });
      case 'grid':
        return (
          <div className={auto ? 'w-grid' : ''} style={{
            ...box, height: undefined, display: 'grid', gap: theme.spacing,
            ...(auto ? {} : { gridTemplateColumns: `repeat(${colsFor(bp as Breakpoint)}, minmax(0,1fr))` }),
          }}>
            {(p.items ?? []).map((it: any, i: number) => (
              <div key={i} className="cms-st" style={{ '--i': i } as CSSProperties}>{link(
                <div className="cms-card" style={{ background: theme.surface, borderRadius: theme.radius, overflow: 'hidden', border: '1px solid #0001', height: '100%' }}>
                  {it.image && <Pic src={it.image} alt={it.title ?? ''} style={{ width: '100%', height: 90, objectFit: 'cover', display: 'block' }} />}
                  <div style={{ padding: 8, color: theme.text }}><b>{it.title}</b><div style={{ color: theme.mutedText, fontSize: 12 }}>{it.subtitle}</div></div>
                </div>, it.actionType, it.actionValue)}</div>
            ))}
          </div>
        );
      case 'list':
        return (
          <div style={{ ...box, height: undefined }}>
            {p.heading && <h2 style={{ fontWeight: 700, margin: '0 0 6px', fontSize: 16, color: theme.text }}>{p.heading}</h2>}
            {(p.items ?? []).map((it: any, i: number) => (
              <div key={i} className="cms-st" style={{ '--i': i } as CSSProperties}>{link(
                <div style={{ display: 'flex', gap: 10, padding: '8px 0', borderBottom: '1px solid #0001', alignItems: 'center' }}>
                  {it.image && <Pic src={it.image} alt="" style={{ width: 44, height: 44, borderRadius: theme.radius / 2, objectFit: 'cover' }} />}
                  <div><div style={{ color: theme.text }}>{it.title}</div><div style={{ color: theme.mutedText, fontSize: 12 }}>{it.subtitle}</div></div>
                </div>, it.actionType, it.actionValue)}</div>
            ))}
          </div>
        );
      case 'hero': {
        const ov = Math.min(90, Math.max(0, p.overlay ?? 0)) / 100;
        const al = p.align === 'right' ? 'flex-end' : p.align === 'center' ? 'center' : 'flex-start';
        return (
          <div className={boxClass} style={{ ...box, position: 'relative', minHeight: 280, background: s.backgroundColor ?? theme.primary, display: 'flex', alignItems: 'center' }}>
            {p.image && <Pic eager className="cms-px" src={p.image} alt="" style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} />}
            {p.image && <div style={{ position: 'absolute', inset: 0, background: `rgba(0,0,0,${ov})` }} />}
            <div style={{ position: 'relative', width: '100%', padding: theme.spacing * 2, display: 'flex', flexDirection: 'column', alignItems: al, textAlign: p.align, color: s.textColor ?? '#fff' }}>
              <h1 style={{ fontSize: 'clamp(28px, 5vw, 48px)', fontWeight: 800, margin: 0 }}>{fx?.typewriter && p.title ? <Typewriter text={String(p.title)} /> : p.title}</h1>
              {p.subtitle && <p style={{ fontSize: 18, margin: '12px 0 0', maxWidth: 640, whiteSpace: 'pre-wrap' }}>{p.subtitle}</p>}
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 20, justifyContent: al }}>
                {p.buttonLabel && link(btn(p.buttonLabel), p.actionType, p.actionValue, { display: 'inline-block' })}
                {p.button2Label && link(btn(p.button2Label, 'outline'), p.action2Type, p.action2Value, { display: 'inline-block' })}
              </div>
            </div>
          </div>
        );
      }
      case 'cta':
        return (
          <div style={{ ...box, height: undefined, background: s.backgroundColor ?? theme.primary, color: s.textColor ?? '#fff', padding: s.padding ?? theme.spacing * 2, textAlign: 'center', borderRadius: s.borderRadius ?? theme.radius }}>
            <h2 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>{p.title}</h2>
            {p.text && <p style={{ margin: '8px 0 0', whiteSpace: 'pre-wrap' }}>{p.text}</p>}
            {p.buttonLabel && link(
              <span style={{ display: 'inline-block', marginTop: 16, padding: '10px 20px', borderRadius: theme.radius, background: '#fff', color: theme.primary, fontWeight: 700 }}>{p.buttonLabel}</span>,
              p.actionType, p.actionValue, { display: 'inline-block' })}
          </div>
        );
      case 'mediaText':
        return (
          <div style={{ ...box, height: undefined, display: 'flex', flexWrap: 'wrap', gap: theme.spacing * 1.5, alignItems: 'center', flexDirection: p.imagePosition === 'right' ? 'row-reverse' : 'row' }}>
            <div style={{ flex: '1 1 280px', minWidth: 0 }}>
              {p.image ? <Pic src={p.image} alt={p.title ?? ''} style={{ width: '100%', borderRadius: s.borderRadius ?? theme.radius, display: 'block', objectFit: 'cover' }} /> : <Empty />}
            </div>
            <div style={{ flex: '1 1 280px', minWidth: 0, color: s.textColor ?? theme.text }}>
              <h2 style={{ fontSize: 26, fontWeight: 700, margin: 0 }}>{p.title}</h2>
              <p style={{ whiteSpace: 'pre-wrap', color: s.textColor ?? theme.mutedText }}>{p.text}</p>
              {p.buttonLabel && link(btn(p.buttonLabel), p.actionType, p.actionValue, { display: 'inline-block' })}
            </div>
          </div>
        );
      case 'features':
        return withHeading(columns(items.map((it, i) => (
          <div key={i} className="cms-card" style={card}>
            <div style={{ fontSize: 28 }}>{it.icon}</div>
            <div style={{ fontWeight: 700, marginTop: 6 }}>{it.title}</div>
            <div style={{ color: theme.mutedText, whiteSpace: 'pre-wrap' }}>{it.subtitle}</div>
          </div>
        ))));
      case 'testimonials':
        return withHeading(columns(items.map((it, i) => (
          <figure key={i} className="cms-card" style={{ ...card, margin: 0 }}>
            <blockquote style={{ margin: 0, fontStyle: 'italic', whiteSpace: 'pre-wrap' }}>“{it.quote}”</blockquote>
            <figcaption style={{ display: 'flex', gap: 10, alignItems: 'center', marginTop: 12 }}>
              {it.avatar && <Pic src={it.avatar} alt="" style={{ width: 40, height: 40, borderRadius: 20, objectFit: 'cover' }} />}
              <span><b>{it.author}</b><br /><span style={{ color: theme.mutedText, fontSize: 12 }}>{it.role}</span></span>
            </figcaption>
          </figure>
        ))));
      case 'faq':
        return withHeading(
          <div style={{ ...box, height: undefined, padding: 0 }}>
            {items.map((it, i) => (
              <details key={i} style={{ ...card, marginBottom: 8, padding: '12px 16px' }}>
                <summary style={{ cursor: 'pointer', fontWeight: 600 }}>{it.question}</summary>
                <p style={{ color: theme.mutedText, whiteSpace: 'pre-wrap', margin: '8px 0 0' }}>{it.answer}</p>
              </details>
            ))}
          </div>);
      case 'stats':
        return columns(items.map((it, i) => (
          <div key={i} style={{ textAlign: 'center', color: s.textColor ?? theme.text }}>
            <div style={{ fontSize: 34, fontWeight: 800, color: s.textColor ?? theme.primary }}>{fx?.countUp && it.value ? <CountUp text={String(it.value)} /> : it.value}</div>
            <div style={{ color: theme.mutedText }}>{it.label}</div>
          </div>
        )));
      case 'pricing':
        return withHeading(columns(items.map((it, i) => (
          <div key={i} className="cms-card" style={{ ...card, border: it.highlight ? `2px solid ${theme.primary}` : card.border, display: 'flex', flexDirection: 'column' }}>
            <div style={{ fontWeight: 700 }}>{it.title}</div>
            <div style={{ fontSize: 32, fontWeight: 800, margin: '6px 0' }}>{it.price}<span style={{ fontSize: 14, fontWeight: 400, color: theme.mutedText }}>{it.period}</span></div>
            <ul style={{ margin: '0 0 12px', paddingLeft: 18, flex: 1, color: theme.mutedText }}>
              {String(it.features ?? '').split('\n').filter(Boolean).map((f: string, k: number) => <li key={k}>{f}</li>)}
            </ul>
            {it.buttonLabel && link(btn(it.buttonLabel, it.highlight ? 'primary' : 'outline'), it.actionType, it.actionValue, { display: 'inline-block' })}
          </div>
        ))));
      case 'gallery':
        return withHeading(columns(items.map((it, i) => <div key={i} style={{ overflow: 'hidden', borderRadius: s.borderRadius ?? theme.radius }}>{link(
          <Pic className="cms-img" src={it.image} alt={it.title ?? ''} style={{ width: '100%', height: p.imageHeight ?? 160, objectFit: 'cover', borderRadius: s.borderRadius ?? theme.radius, display: 'block', background: '#e2e8f0' }} />,
          it.actionType, it.actionValue)}</div>), theme.spacing / 2));
      case 'cardRail':
        return withHeading(
          <div style={{ display: 'flex', gap: theme.spacing, overflowX: 'auto', scrollSnapType: 'x mandatory', paddingBottom: 6, ...box, height: undefined }}>
            {items.map((it, i) => (
              <div key={i} className="cms-st" style={{ flex: `0 0 ${p.cardWidth ?? 220}px`, scrollSnapAlign: 'start', '--i': i } as CSSProperties}>{link(
                <div className="cms-card" style={{ background: theme.surface, borderRadius: theme.radius, overflow: 'hidden', border: '1px solid #0001', height: '100%' }}>
                  {it.image && <Pic src={it.image} alt={it.title ?? ''} style={{ width: '100%', height: 120, objectFit: 'cover', display: 'block' }} />}
                  <div style={{ padding: 10, color: theme.text }}><b>{it.title}</b><div style={{ color: theme.mutedText, fontSize: 12 }}>{it.subtitle}</div></div>
                </div>, it.actionType, it.actionValue)}</div>
            ))}
          </div>);
      case 'video': {
        const emb = videoEmbed(p.url);
        const url = safeUrl(p.url);
        const ratio = String(p.aspect ?? '16:9').replace(':', ' / ');
        return (
          <div style={{ ...box, height: undefined, aspectRatio: ratio, background: '#000' }}>
            {!url ? <Empty label="Add a video URL" />
              : emb ? <iframe src={emb} title="video" allow="accelerometer; encrypted-media; picture-in-picture; fullscreen" allowFullScreen style={{ width: '100%', height: '100%', border: 0 }} />
              : <video src={url} poster={p.poster || undefined} controls playsInline style={{ width: '100%', height: '100%' }} />}
          </div>
        );
      }
      case 'embed': {
        const url = safeUrl(p.url);
        return <div style={{ ...box, height: undefined }}>{url && /^https?:/i.test(url)
          ? <iframe src={url} title="embed" loading="lazy" referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-popups allow-forms" style={{ width: '100%', height: p.height ?? 360, border: 0, borderRadius: s.borderRadius }} />
          : <Empty label="Add an https:// embed URL" />}</div>;
      }
      case 'alert': {
        const c = ({ info: ['#e0f2fe', '#075985'], success: ['#dcfce7', '#166534'], warning: ['#fef9c3', '#854d0e'], error: ['#fee2e2', '#991b1b'] } as Record<string, string[]>)[p.variant] ?? ['#e0f2fe', '#075985'];
        return (
          <div role="alert" style={{ ...box, height: undefined, background: s.backgroundColor ?? c[0], color: s.textColor ?? c[1], padding: s.padding ?? 12, borderRadius: s.borderRadius ?? theme.radius }}>
            {p.title && <b>{p.title}</b>}<div style={{ whiteSpace: 'pre-wrap' }}>{p.text}</div>
          </div>
        );
      }
      case 'chips':
        return (
          <div style={{ ...box, height: undefined, display: 'flex', flexWrap: 'wrap', gap: 8, justifyContent: p.align === 'center' ? 'center' : p.align === 'right' ? 'flex-end' : 'flex-start' }}>
            {items.map((it, i) => <span key={i} className="cms-st" style={{ '--i': i } as CSSProperties}>{link(
              <span style={{ display: 'inline-block', padding: '6px 14px', borderRadius: 999, background: theme.surface, border: `1px solid ${theme.primary}`, color: theme.primary, fontSize: 14 }}>{it.title}</span>,
              it.actionType, it.actionValue, { display: 'inline-block' })}</span>)}
          </div>
        );
      case 'form':
        if (site && !p.form) return null;
        return <div style={{ ...box, height: undefined, padding: s.padding, background: undefined }}>
          <FormWidget form={p.form} heading={p.heading} description={p.description} theme={theme} preview={!site} loadOptions={site ? undefined : adminLookup} />
        </div>;
      case 'lottie':
        return <div style={{ ...box, height: undefined }}><LottieBox url={p.url} loop={p.loop !== false} autoplay={p.autoplay !== false} speed={p.speed} label={p.label} height={rule.height ?? s.height} /></div>;
      case 'products':
        if (!items.length) return site ? null : <Empty label="Products appear here once you add some" />;
        return withHeading(p.layout === 'rail'
          ? <div style={{ display: 'flex', gap: theme.spacing, overflowX: 'auto', scrollSnapType: 'x mandatory', paddingBottom: 6 }}>
              {items.map((x, i) => <div key={x.id} style={{ flex: '0 0 220px', scrollSnapAlign: 'start', '--i': i } as CSSProperties}><ProductCard p={x} theme={theme} /></div>)}
            </div>
          : columns(items.map((x) => <ProductCard key={x.id} p={x} theme={theme} />)));
      case 'bookableServices':
        if (!items.length) return site ? null : <Empty label="Bookable services appear here once you add some" />;
        return withHeading(p.layout === 'rail'
          ? <div style={{ display: 'flex', gap: theme.spacing, overflowX: 'auto', scrollSnapType: 'x mandatory', paddingBottom: 6 }}>
              {items.map((s, i) => <div key={s.id} style={{ flex: '0 0 240px', scrollSnapAlign: 'start', '--i': i } as CSSProperties}><ServiceCard s={s} theme={theme} /></div>)}
            </div>
          : columns(items.map((s) => <ServiceCard key={s.id} s={s} theme={theme} />)));
      case 'dataList':
        if (!items.length) return site ? null : <Empty label={p.model ? 'Records appear here once some are published' : 'Choose a collection in the settings'} />;
        return withHeading(p.layout === 'rail'
          ? <div style={{ display: 'flex', gap: theme.spacing, overflowX: 'auto', scrollSnapType: 'x mandatory', paddingBottom: 6 }}>
              {items.map((r, i) => <div key={r.id} style={{ flex: '0 0 240px', scrollSnapAlign: 'start', '--i': i } as CSSProperties}><RecordCard model={p.model} r={r} theme={theme} /></div>)}
            </div>
          : columns(items.map((r) => <RecordCard key={r.id} model={p.model} r={r} theme={theme} />)));
      case 'restaurants':
        if (!items.length) return site ? null : <Empty label="Restaurants appear here once some are added" />;
        return withHeading(p.layout === 'rail'
          ? <div style={{ display: 'flex', gap: theme.spacing, overflowX: 'auto', scrollSnapType: 'x mandatory', paddingBottom: 6 }}>
              {items.map((r, i) => <div key={r.id} style={{ flex: '0 0 260px', scrollSnapAlign: 'start', '--i': i } as CSSProperties}><RestaurantCard r={r} theme={theme} /></div>)}
            </div>
          : columns(items.map((r) => <RestaurantCard key={r.id} r={r} theme={theme} />)));
      case 'cuisines':
        if (!items.length) return site ? null : <Empty label="Cuisines appear here once some are added" />;
        return withHeading(
          <div style={{ display: 'flex', gap: 16, overflowX: 'auto', paddingBottom: 6 }}>
            {items.map((c, i) => (
              <a key={i} href={`/restaurants?cuisine=${encodeURIComponent(c.cuisine ?? c.title)}`} className="cms-st" style={{ flex: '0 0 auto', width: 84, textAlign: 'center', color: theme.text, textDecoration: 'none', '--i': i } as CSSProperties}>
                <div style={{ width: 84, height: 84, borderRadius: '50%', overflow: 'hidden', background: '#e2e8f0', display: 'grid', placeItems: 'center' }}>
                  {c.image ? <Pic src={c.image} alt={c.title} style={{ width: '100%', height: '100%', objectFit: 'cover' }} /> : <span style={{ fontSize: 28 }}>🍽️</span>}
                </div>
                <div style={{ fontSize: 13, marginTop: 6 }}>{c.title}</div>
              </a>
            ))}
          </div>);
      case 'spacer': return <div style={{ height: p.height ?? 16 }} />;
      case 'divider': return <hr style={{ border: 0, borderTop: '1px solid #0002', margin: s.margin ?? 8 }} />;
      default: return site ? null : <Empty label={`Unknown widget: ${w.type}`} />;
    }
  })();

  // Layout wrappers: maxWidth centers the widget; fullBleed spans the whole viewport on the real site.
  let out = content;
  if (s.maxWidth) out = <div style={{ maxWidth: s.maxWidth, marginInline: 'auto', width: '100%' }}>{out}</div>;
  if (s.fullBleed) out = site
    ? <div style={{ width: '100vw', marginLeft: 'calc(50% - 50vw)' }}>{out}</div>
    : <div style={{ outline: '1px dashed #6366f1' }} title="Full width on the website">{out}</div>;
  return visClass ? <div className={visClass}>{out}</div> : <>{out}</>;
}

const Empty = ({ label = 'No image' }: { label?: string }) => (
  <div style={{ background: '#e2e8f0', color: '#64748b', display: 'flex', alignItems: 'center', justifyContent: 'center', minHeight: 60, height: '100%' }}>{label}</div>
);

/** Slides swap with the chosen transition (slide, fade, zoom or flip), autoplay, dots and swipe. Without a transition it just switches. */
function Carousel({ items, p, box, boxClass, theme, href, transition = 'none', ms = 600, ease = 'ease' }: {
  items: any[]; p: any; box: CSSProperties; boxClass: string; theme: Theme; href: (t?: string, v?: string) => string | null;
  transition?: CarouselTransition | 'none'; ms?: number; ease?: string;
}) {
  const [i, setI] = useState(0);
  const downX = useRef<number | null>(null);
  const go = (d: number) => setI((x) => (items.length ? (x + d + items.length) % items.length : 0));
  useEffect(() => {
    if (!p.autoplay || items.length < 2) return;
    const t = setInterval(() => setI((x) => (x + 1) % items.length), Math.max(1000, p.intervalMs ?? 4000));
    return () => clearInterval(t);
  }, [p.autoplay, p.intervalMs, items.length]);

  const slideStyle = (k: number): CSSProperties => {
    const active = k === i; const rel = k - i;
    const base: CSSProperties = { position: 'absolute', inset: 0, transitionProperty: 'transform, opacity', transitionDuration: `${transition === 'none' ? 0 : ms}ms`, transitionTimingFunction: ease, pointerEvents: active ? 'auto' : 'none' };
    switch (transition) {
      case 'slide': return { ...base, transform: `translate3d(${rel * 100}%,0,0)` };
      case 'zoom': return { ...base, opacity: active ? 1 : 0, transform: `scale(${active ? 1 : 1.15})` };
      case 'flip': return { ...base, opacity: active ? 1 : 0, transform: `perspective(1000px) rotateY(${active ? 0 : rel < 0 ? -70 : 70}deg)` };
      default: return { ...base, opacity: active ? 1 : 0 }; // fade and none
    }
  };
  return (
    <div
      className={boxClass} role="group" aria-roledescription="carousel"
      style={{ ...box, position: 'relative', minHeight: 120, touchAction: 'pan-y', ...(boxClass ? {} : { height: box.height ?? 180 }) }}
      onPointerDown={(e) => { downX.current = e.clientX; }}
      onPointerUp={(e) => { if (downX.current !== null) { const dx = e.clientX - downX.current; if (Math.abs(dx) > 50) go(dx < 0 ? 1 : -1); } downX.current = null; }}
    >
      {items.map((it, k) => {
        const h = href(it.actionType, it.actionValue);
        const inner = (
          <>
            {it.image ? <Pic eager={k === 0} src={it.image} alt={it.title ?? ''} draggable={false} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover' }} /> : <Empty label="Slide" />}
            <div style={{ position: 'absolute', left: 12, bottom: 24, color: '#fff', textShadow: '0 1px 4px #000a' }}><b style={{ fontSize: 18 }}>{it.title}</b><div>{it.subtitle}</div></div>
          </>
        );
        return (
          <div key={k} style={slideStyle(k)} aria-hidden={k !== i}>
            {h ? <a href={h} data-track="" tabIndex={k === i ? 0 : -1} style={{ position: 'absolute', inset: 0, color: 'inherit', textDecoration: 'none' }}>{inner}</a> : inner}
          </div>
        );
      })}
      {p.showDots !== false && items.length > 1 && (
        <div style={{ position: 'absolute', bottom: 6, width: '100%', display: 'flex', justifyContent: 'center', gap: 5 }}>
          {items.map((_, k) => <button key={k} type="button" aria-label={`Slide ${k + 1}`} onClick={() => setI(k)} style={{ cursor: 'pointer', width: 8, height: 8, borderRadius: 4, border: 0, padding: 0, background: k === i ? theme.primary : '#fff9' }} />)}
        </div>
      )}
    </div>
  );
}
