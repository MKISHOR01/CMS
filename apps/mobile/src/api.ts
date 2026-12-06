import type { PublicConfig, PublicScreen } from '@cms/shared';

// Android emulator: use http://10.0.2.2:4000/api/v1. Physical device: use your computer's LAN IP.
export const API = process.env.EXPO_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
const ORIGIN = API.replace(/\/api\/v1\/?$/, '');

async function get<T>(path: string): Promise<T> {
  const r = await fetch(`${API}${path}`);
  if (!r.ok) throw new Error(`${r.status}`);
  return r.json();
}
const q = (lang?: string) => (lang ? `?lang=${encodeURIComponent(lang)}` : '');
export const fetchConfig = (lang?: string) => get<PublicConfig>(`/public/config${q(lang)}`);
export const fetchScreen = (key: string, lang?: string) => get<PublicScreen>(`/public/screens/${encodeURIComponent(key)}${q(lang)}`);

const UPLOAD_RE = /\/uploads\/([0-9a-f-]{36}\.(?:png|jpe?g|webp))$/i;
const WIDTHS = [320, 640, 960, 1280, 1920];
/** Uploaded images come resized (WebP) from the API, sized for this screen. Other URLs are used as they are. */
export function optimizeImage(uri: string, pixelWidth: number): string {
  if (!uri.startsWith(ORIGIN)) return uri;
  const m = uri.match(UPLOAD_RE);
  if (!m) return uri;
  const w = WIDTHS.find((x) => x >= pixelWidth) ?? WIDTHS[WIDTHS.length - 1];
  return `${API}/img/${m[1]}?w=${w}`;
}

export interface SubmitResult { ok: boolean; message?: string; errors?: Record<string, string> }

/** Sends a form submission. The server validates again; field errors come back in `errors`. */
export async function submitForm(key: string, values: Record<string, unknown>): Promise<SubmitResult> {
  try {
    const r = await fetch(`${API}/public/forms/${encodeURIComponent(key)}/submit`, {
      method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(values),
    });
    const body = await r.json().catch(() => ({}));
    if (r.ok) return { ok: true, message: body.message };
    if (body.errors) return { ok: false, errors: body.errors };
    return { ok: false, message: r.status === 429 ? 'Too many attempts. Please wait a minute.' : 'Could not send the form. Please try again.' };
  } catch {
    return { ok: false, message: 'Network error. Please try again.' };
  }
}

/** Anonymous counters (no device id, no user id). Failures are ignored on purpose. */
export function track(e: { type: 'view' | 'click'; screenKey: string; widgetId?: string; label?: string }) {
  fetch(`${API}/public/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ platform: 'mobile', ...e, ...(e.label ? { label: e.label.slice(0, 80) } : {}) }) }).catch(() => undefined);
}

export function registerPushToken(token: string, platform: string, lang?: string) {
  return fetch(`${API}/public/push/register`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ token, platform, lang }) }).catch(() => undefined);
}
