import { API } from './api';
const TOKEN_KEY = 'kk_ct';
/** The signed-in visitor's token (one place, shared by every module). */
export const customerToken = {
  get: () => (typeof window === 'undefined' ? null : localStorage.getItem(TOKEN_KEY)),
  set: (t: string) => localStorage.setItem(TOKEN_KEY, t),
  clear: () => localStorage.removeItem(TOKEN_KEY),
};
export class ApiError extends Error { constructor(message: string, public status: number, public issues: string[] = []) { super(message); } }
/** Calls an API path as the signed-in visitor (if any). A 401 signs the visitor out everywhere on the page. */
export async function callAsVisitor<T = any>(base: string, path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  const token = customerToken.get();
  const res = await fetch(`${API}${base}${path}`, {
    method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
    headers: { ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
    body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
  });
  if (res.status === 401 && token) { customerToken.clear(); window.dispatchEvent(new Event('kk-signed-out')); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const m = json.message;
    const issues: string[] = Array.isArray(m) ? m : [];
    throw new ApiError(Array.isArray(m) ? m.join('. ') : m ?? `Something went wrong (${res.status})`, res.status, issues);
  }
  return json as T;
}
export const accountApi = <T = any>(path: string, opts?: { method?: string; body?: unknown }) => callAsVisitor<T>('/account', path, opts);
export const bookingsApi = <T = any>(path: string, opts?: { method?: string; body?: unknown }) => callAsVisitor<T>('/bookings', path, opts);
export const storeApi = <T = any>(path: string, opts?: { method?: string; body?: unknown }) => callAsVisitor<T>('/store', path, opts);
