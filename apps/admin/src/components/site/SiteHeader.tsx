'use client';
import { useState } from 'react';
import { HeaderSettings, SiteSettings, Theme } from '@cms/shared';
import { resolveHref } from '@/lib/links';
import LanguageSwitcher from './LanguageSwitcher';
import ShopNav from '../shop/ShopNav';
import AccountNav from '../account/AccountNav';
import StoreNav from '../store/StoreNav';

interface Props {
  header: HeaderSettings; site: SiteSettings; theme: Theme;
  screens: { key: string; name: string }[];
  wrap: React.CSSProperties;
  lang: string;
  shop?: boolean;
  /** visitor sign-in is on (the shop shows its own links) */
  accounts?: boolean; bookings?: boolean; store?: boolean;
}

/** Configurable website header: logo, menu (auto or custom), CTA button, sticky, mobile hamburger. */
export default function SiteHeader({ header, site, theme, screens, wrap, lang, shop, accounts, bookings, store }: Props) {
  const [open, setOpen] = useState(false);
  const bg = header.backgroundColor || theme.surface;
  const fg = header.textColor || theme.text;
  const links = header.menuSource === 'custom'
    ? header.links.map((l) => ({ label: l.label, href: resolveHref(l.actionType, l.actionValue, site.homeScreenKey) }))
    : screens.map((s) => ({ label: s.name, href: s.key === site.homeScreenKey ? '/' : `/${encodeURIComponent(s.key)}` }));
  const cta = resolveHref(header.ctaActionType, header.ctaActionValue, site.homeScreenKey);
  const justify = header.layout === 'center' ? 'center' : header.layout === 'left' ? 'flex-start' : 'space-between';

  const menu = links.filter((l) => l.href).map((l) => (
    <a key={l.label + l.href} href={l.href!} style={{ color: fg, opacity: 0.8, textDecoration: 'none' }}>{l.label}</a>
  ));
  const ctaBtn = header.ctaLabel && cta ? (
    <a href={cta} style={{ background: theme.primary, color: '#fff', padding: '8px 16px', borderRadius: theme.radius, fontWeight: 600, textDecoration: 'none' }}>{header.ctaLabel}</a>
  ) : null;

  return (
    <header style={{
      background: bg, color: fg, borderBottom: header.border ? '1px solid #0001' : undefined,
      position: header.sticky ? 'sticky' : 'static', top: 0, zIndex: 50,
    }}>
      <div className="mx-auto flex flex-wrap items-center" style={{ ...wrap, minHeight: header.height, justifyContent: justify, gap: 24 }}>
        <a href="/" style={{ display: 'flex', alignItems: 'center', gap: 8, color: fg, fontWeight: 700, fontSize: 18, textDecoration: 'none' }}>
          {header.logo && <img src={header.logo} alt={site.siteName} style={{ height: header.logoHeight, width: 'auto' }} />}
          {(header.showSiteName || !header.logo) && site.siteName}
        </a>
        <nav className="hidden items-center gap-5 text-sm md:flex">{menu}{shop && <ShopNav color={fg} />}{store && <StoreNav color={fg} />}{accounts && !shop && <AccountNav color={fg} bookings={bookings} />}{ctaBtn}<LanguageSwitcher languages={site.languages} current={lang} color={fg} /></nav>
        <button aria-label="Menu" className="md:hidden" style={{ color: fg, fontSize: 24, background: 'none', border: 0 }} onClick={() => setOpen(!open)}>{open ? '✕' : '☰'}</button>
        {open && (
          <nav className="flex w-full flex-col gap-3 pb-3 text-sm md:hidden" onClick={() => setOpen(false)}>{menu}{shop && <ShopNav color={fg} />}{store && <StoreNav color={fg} />}{accounts && !shop && <AccountNav color={fg} bookings={bookings} />}{ctaBtn}<div onClick={(e) => e.stopPropagation()}><LanguageSwitcher languages={site.languages} current={lang} color={fg} /></div></nav>
        )}
      </div>
    </header>
  );
}
