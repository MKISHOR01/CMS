'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { PermissionKey } from '@cms/shared';
import { api } from './api';
import { adminHref } from './paths';

export interface Me { id: string; email: string; name: string; role: 'super_admin' | 'admin' | 'editor'; permissions: PermissionKey[]; totpEnabled?: boolean }

/** Can this user open the tab? Super admins can open everything. */
export const can = (me: Me, key: PermissionKey) => me.role === 'super_admin' || me.permissions.includes(key);
const Ctx = createContext<Me | null>(null);
export const useMe = () => useContext(Ctx)!;

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [me, setMe] = useState<Me | null>(null);
  const router = useRouter();
  useEffect(() => {
    if (!localStorage.getItem('at')) { router.replace(adminHref('/login')); return; }
    api<Me>('/auth/me').then(setMe).catch(() => router.replace(adminHref('/login')));
  }, [router]);
  if (!me) return <div className="p-8 text-sm text-slate-500">Loading…</div>;
  return <Ctx.Provider value={me}>{children}</Ctx.Provider>;
}
