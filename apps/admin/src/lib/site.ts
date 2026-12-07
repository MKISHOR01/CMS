import { cookies } from 'next/headers';
import { DEFAULT_ANIMATION_SETTINGS, DEFAULT_FEATURES, DEFAULT_LAYOUT, DEFAULT_SITE, DEFAULT_THEME, PublicConfig, PublicScreen } from '@cms/shared';

/** Server-side API base. API_URL is private to the server; falls back to the public one. */
const BASE = process.env.API_URL ?? process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
const REVALIDATE = 15; // seconds: published changes show on the site within this time

/** The visitor's chosen language (cookie), or '' for the site default. The API ignores languages that are not enabled. */
export function chosenLang(): string {
  const v = cookies().get('lang')?.value ?? '';
  return /^[a-z]{2,3}$/.test(v) ? v : '';
}
const q = (lang: string) => (lang ? `?lang=${lang}` : '');

export async function getConfig(lang = chosenLang()): Promise<PublicConfig> {
  try {
    const r = await fetch(`${BASE}/public/config${q(lang)}`, { next: { revalidate: REVALIDATE } });
    if (r.ok) return r.json();
  } catch { /* API down: render with defaults */ }
  return { theme: DEFAULT_THEME, site: DEFAULT_SITE, features: DEFAULT_FEATURES, animations: DEFAULT_ANIMATION_SETTINGS, layout: DEFAULT_LAYOUT, screens: [] };
}

export async function getScreen(key: string, lang = chosenLang()): Promise<PublicScreen | null> {
  try {
    const r = await fetch(`${BASE}/public/screens/${encodeURIComponent(key)}${q(lang)}`, { next: { revalidate: REVALIDATE } });
    return r.ok ? r.json() : null;
  } catch { return null; }
}

/** The unpublished draft behind a private link. Never cached. */
export async function getPreview(token: string, lang = chosenLang()): Promise<PublicScreen | null> {
  try {
    const r = await fetch(`${BASE}/public/preview/${encodeURIComponent(token)}${q(lang)}`, { cache: 'no-store' });
    return r.ok ? r.json() : null;
  } catch { return null; }
}

/** Public shop data, rendered on the server so restaurants and menus can be found by search engines. */
export async function getShop<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${BASE}/shop${path}`, { next: { revalidate: 15 } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; }
}
/** Public custom-data collections, rendered on the server so they can be found by search engines. */
export async function getData<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${BASE}/public/data${path}`, { next: { revalidate: REVALIDATE } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; }
}
/** Public bookable services, rendered on the server. */
export async function getBookings<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${BASE}/bookings${path}`, { next: { revalidate: 15 } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; }
}
/** Public store data (products, categories), rendered on the server. */
export async function getStore<T>(path: string): Promise<T | null> {
  try {
    const r = await fetch(`${BASE}/store${path}`, { next: { revalidate: 15 } });
    return r.ok ? ((await r.json()) as T) : null;
  } catch { return null; }
}
