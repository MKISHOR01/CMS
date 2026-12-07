'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Theme } from '@cms/shared';
import { accountApi, customerToken } from '@/lib/account-api';
export interface Customer { id: string; phone: string; name: string | null; email: string | null }
interface Ctx {
  theme: Theme; customer: Customer | null; ready: boolean; shop: boolean;
  signIn: (token: string, customer: Customer) => void; signOut: () => void; refreshCustomer: () => Promise<void>;
}
const NONE: Ctx = { theme: undefined as unknown as Theme, customer: null, ready: true, shop: false, signIn: () => undefined, signOut: () => undefined, refreshCustomer: async () => undefined };
const AccountCtx = createContext<Ctx>(NONE);
export const useAccount = () => useContext(AccountCtx);
/** Who is signed in. Shared by every module that needs a visitor account (shop, bookings, ...). */
export default function AccountProvider({ theme, shop, children }: { theme: Theme; shop: boolean; children: React.ReactNode }) {
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    const onOut = () => setCustomer(null);
    window.addEventListener('kk-signed-out', onOut);
    if (customerToken.get()) accountApi<Customer>('/me').then(setCustomer).catch(() => undefined).finally(() => setReady(true)); else setReady(true);
    return () => window.removeEventListener('kk-signed-out', onOut);
  }, []);
  const refreshCustomer = useCallback(async () => { setCustomer(await accountApi<Customer>('/me')); }, []);
  const value = useMemo<Ctx>(() => ({
    theme, shop, customer, ready, refreshCustomer,
    signIn: (t, c) => { customerToken.set(t); setCustomer(c); },
    signOut: () => { customerToken.clear(); setCustomer(null); },
  }), [theme, shop, customer, ready, refreshCustomer]);
  return <AccountCtx.Provider value={value}>{children}</AccountCtx.Provider>;
}
