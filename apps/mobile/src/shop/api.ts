import AsyncStorage from '@react-native-async-storage/async-storage';
import { API } from '../api';
const TOKEN_KEY = 'kk_ct';
let token: string | null = null;
let onSignedOut: (() => void) | null = null;
export const customerToken = {
  load: async () => { token = await AsyncStorage.getItem(TOKEN_KEY); return token; },
  set: async (t: string) => { token = t; await AsyncStorage.setItem(TOKEN_KEY, t); },
  clear: async () => { token = null; await AsyncStorage.removeItem(TOKEN_KEY); },
  has: () => !!token,
  onSignedOut: (fn: () => void) => { onSignedOut = fn; },
};
export class ShopError extends Error { constructor(message: string, public status: number) { super(message); } }
/** Calls the shop API as the signed-in customer (if any). A 401 signs the customer out. */
export async function shopApi<T = any>(path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}/shop${path}`, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: { ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch { throw new ShopError('Cannot reach the server. Check your connection.', 0); }
  if (res.status === 401 && token) { await customerToken.clear(); onSignedOut?.(); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const m = (json as any).message;
    throw new ShopError(Array.isArray(m) ? m.join('. ') : m ?? `Something went wrong (${res.status})`, res.status);
  }
  return json as T;
}
