'use client';
import { createContext, useContext, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { AnimationSettings, DEFAULT_ANIMATION_SETTINGS, DEFAULT_FEATURES, DEFAULT_SITE, FeatureFlags, FeatureKey, PermissionKey, SiteSettings, TAB_FEATURE } from '@cms/shared';
import { api } from './api';
import { adminHref } from './paths';

export interface Me { id: string; email: string; name: string; role: 'super_admin' | 'admin' | 'editor'; permissions: PermissionKey[]; totpEnabled?: boolean }
export interface Runtime { site: SiteSettings; features: FeatureFlags; animations: AnimationSettings }
type RuntimeValue = Runtime & { refresh: () => Promise<void> };

const MeCtx = createContext<Me | null>(null);
const RuntimeCtx = createContext<RuntimeValue>({ site: DEFAULT_SITE, features: DEFAULT_FEATURES, animations: DEFAULT_ANIMATION_SETTINGS, refresh: async () => undefined });
export const useMe = () => useContext(MeCtx)!;
/** Which optional features are on, and the effective site settings (languages collapse when "Multiple languages" is off). */
/** `refresh()` re-reads the switches after a super admin changes them, so the menu updates without a reload. */
export const useRuntime = () => useContext(RuntimeCtx);
export const useFeature = (key: FeatureKey) => useContext(RuntimeCtx).features[key];

/**
 * Can this user open the tab? Super admins can open everything. A tab that belongs to a switched-off feature
 * is closed for everyone, including super admins (they switch it back on in Features & keys).
 */
export const can = (me: Me, key: PermissionKey, features?: FeatureFlags) => {
  const feature = TAB_FEATURE[key];
  if (feature && features && !features[feature]) return false;
  return me.role === 'super_admin' || me.permissions.includes(key);
};

export function AuthGate({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<{ me: Me; runtime: Runtime } | null>(null);
  const router = useRouter();
  useEffect(() => {
    if (!localStorage.getItem('at')) { router.replace(adminHref('/login')); return; }
    Promise.all([api<Me>('/auth/me'), api<Runtime>('/settings/runtime')])
      .then(([me, runtime]) => setState({ me, runtime }))
      .catch(() => router.replace(adminHref('/login')));
  }, [router]);
  if (!state) return <div className="p-8 text-sm text-slate-500">Loading…</div>;
  const refresh = async () => { const runtime = await api<Runtime>('/settings/runtime'); setState((s) => (s ? { ...s, runtime } : s)); };
  return <MeCtx.Provider value={state.me}><RuntimeCtx.Provider value={{ ...state.runtime, refresh }}>{children}</RuntimeCtx.Provider></MeCtx.Provider>;
}
