import React, { createContext, useContext, useEffect, useMemo, useState } from 'react';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme } from '@cms/shared';
import { API } from './api';

const TOKEN_KEY = 'kk_ct';
let token: string | null = null;
let onSignedOut: (() => void) | null = null;
/** The signed-in visitor's token, kept on the phone. One place for every module. */
export const customerToken = {
  load: async () => { token = await AsyncStorage.getItem(TOKEN_KEY); return token; },
  set: async (t: string) => { token = t; await AsyncStorage.setItem(TOKEN_KEY, t); },
  clear: async () => { token = null; await AsyncStorage.removeItem(TOKEN_KEY); },
  has: () => !!token,
};
export class ApiError extends Error { constructor(message: string, public status: number) { super(message); } }
/** Calls an API path as the signed-in visitor (if any). A 401 signs the visitor out. */
export async function callAsVisitor<T = any>(base: string, path: string, opts: { method?: string; body?: unknown } = {}): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API}${base}${path}`, {
      method: opts.method ?? (opts.body !== undefined ? 'POST' : 'GET'),
      headers: { ...(opts.body !== undefined ? { 'content-type': 'application/json' } : {}), ...(token ? { authorization: `Bearer ${token}` } : {}) },
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch { throw new ApiError('Cannot reach the server. Check your connection.', 0); }
  if (res.status === 401 && token) { await customerToken.clear(); onSignedOut?.(); }
  const json = await res.json().catch(() => ({}));
  if (!res.ok) {
    const m = (json as any).message;
    throw new ApiError(Array.isArray(m) ? m.join('. ') : m ?? `Something went wrong (${res.status})`, res.status);
  }
  return json as T;
}
export const accountApi = <T = any>(path: string, opts?: { method?: string; body?: unknown }) => callAsVisitor<T>('/account', path, opts);
export const bookingsApi = <T = any>(path: string, opts?: { method?: string; body?: unknown }) => callAsVisitor<T>('/bookings', path, opts);

export interface Customer { id: string; phone: string; name: string | null; email: string | null }
interface Ctx {
  theme: Theme; customer: Customer | null; ready: boolean;
  signIn: (token: string, customer: Customer) => Promise<void>; signOut: () => Promise<void>; refreshCustomer: () => Promise<void>;
}
const AccountCtx = createContext<Ctx | null>(null);
export const useAccount = () => useContext(AccountCtx)!;
/**
 * Who is signed in, plus the theme for the shared screen pieces. Always mounted; when visitor sign-in is switched off
 * on the server (`enabled` false) nobody is ever signed in.
 */
export function AccountProvider({ theme, enabled, children }: { theme: Theme; enabled: boolean; children: React.ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    onSignedOut = () => setCustomer(null);
    if (!enabled) { setCustomer(null); setReady(true); return; }
    let live = true;
    (async () => {
      if (await customerToken.load()) await accountApi<Customer>('/me').then((c) => live && setCustomer(c)).catch(() => undefined);
      if (live) setReady(true);
    })();
    return () => { live = false; };
  }, [enabled]);
  const value = useMemo<Ctx>(() => ({
    theme, customer, ready,
    signIn: async (t, c) => { await customerToken.set(t); setCustomer(c); },
    signOut: async () => { await customerToken.clear(); setCustomer(null); },
    refreshCustomer: async () => { setCustomer(await accountApi<Customer>('/me')); },
  }), [theme, customer, ready]);
  return <AccountCtx.Provider value={value}>{children}</AccountCtx.Provider>;
}
