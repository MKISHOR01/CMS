import { adminHref } from './paths';

export const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

const get = (k: string) => (typeof window === 'undefined' ? null : localStorage.getItem(k));

export const tokens = {
  set(a: string, r: string) { localStorage.setItem('at', a); localStorage.setItem('rt', r); },
  clear() { localStorage.removeItem('at'); localStorage.removeItem('rt'); localStorage.removeItem('user'); },
};

async function refresh(): Promise<boolean> {
  const rt = get('rt');
  if (!rt) return false;
  const r = await fetch(`${API}/auth/refresh`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ refreshToken: rt }) });
  if (!r.ok) return false;
  const d = await r.json();
  tokens.set(d.accessToken, d.refreshToken);
  return true;
}

export async function api<T = any>(path: string, opts: { method?: string; body?: any; form?: FormData } = {}, retry = true): Promise<T> {
  const headers: Record<string, string> = {};
  const at = get('at');
  if (at) headers.authorization = `Bearer ${at}`;
  if (opts.body !== undefined) headers['content-type'] = 'application/json';
  const res = await fetch(`${API}${path}`, {
    method: opts.method ?? (opts.body || opts.form ? 'POST' : 'GET'), headers,
    body: opts.form ?? (opts.body !== undefined ? JSON.stringify(opts.body) : undefined),
  });
  if (res.status === 401 && retry && (await refresh())) return api(path, opts, false);
  if (res.status === 401) { tokens.clear(); if (typeof window !== 'undefined') window.location.href = adminHref('/login'); }
  if (!res.ok) {
    const e = await res.json().catch(() => ({}));
    const err: Error & { errors?: Record<string, string> } = new Error(Array.isArray(e.message) ? e.message.join(', ') : e.message ?? `Request failed (${res.status})`);
    err.errors = e.errors; // field -> message, from server-side validation
    throw err;
  }
  return res.json().catch(() => ({}) as T);
}
