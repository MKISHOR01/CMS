'use client';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useState } from 'react';
import { PermissionKey, TAB_FEATURE } from '@cms/shared';
import { can, useMe, useRuntime } from '@/lib/auth';
import { api, tokens } from '@/lib/api';
import { ADMIN_BASE, adminHref } from '@/lib/paths';

/** perm: tab key granted by a super admin. 'super': super admin only. undefined: everyone. */
type Perm = PermissionKey | 'super' | undefined;
interface Item { href: string; label: string; perm?: Perm }

const SECTIONS: { title?: string; items: Item[] }[] = [
  { items: [{ href: '/', label: 'Home' }] },
  { title: 'Shop', items: [
    { href: '/orders', label: 'Orders', perm: 'orders' },
    { href: '/menu', label: 'Menu & prices', perm: 'menu' },
    { href: '/restaurants', label: 'Restaurants', perm: 'restaurants' },
    { href: '/customers', label: 'Customers', perm: 'customers' },
    { href: '/shop-settings', label: 'Shop settings', perm: 'super' },
  ] },
  { title: 'Store', items: [
    { href: '/store-orders', label: 'Store orders', perm: 'storeOrders' },
    { href: '/products', label: 'Products', perm: 'products' },
    { href: '/store-settings', label: 'Store settings', perm: 'super' },
  ] },
  { title: 'Bookings', items: [
    { href: '/bookings', label: 'Bookings', perm: 'bookings' },
    { href: '/services', label: 'Bookable services', perm: 'services' },
  ] },
  { title: 'Data', items: [
    { href: '/data', label: 'Custom data', perm: 'records' },
  ] },
  { title: 'Content', items: [
    { href: '/content', label: 'Page content', perm: 'content' },
    { href: '/media', label: 'Media library', perm: 'media' },
    { href: '/master', label: 'Master data', perm: 'master' },
    { href: '/submissions', label: 'Form entries', perm: 'submissions' },
    { href: '/analytics', label: 'Analytics', perm: 'analytics' },
  ] },
  { title: 'Website', items: [
    { href: '/screens', label: 'Screens', perm: 'screens' },
    { href: '/approvals', label: 'Approvals', perm: 'approvals' },
    { href: '/forms', label: 'Form builder', perm: 'forms' },
    { href: '/layout-settings', label: 'Header & footer', perm: 'layout' },
    { href: '/theme', label: 'Theme & colors', perm: 'theme' },
    { href: '/animations', label: 'Animations', perm: 'super' },
  ] },
  { title: 'Advanced', items: [
    { href: '/push', label: 'Push notifications', perm: 'push' },
    { href: '/datasources', label: 'Data sources', perm: 'datasources' },
    { href: '/logs', label: 'Logs', perm: 'logs' },
    { href: '/settings', label: 'Settings', perm: 'settings' },
    { href: '/users', label: 'Users & access', perm: 'super' },
    { href: '/features', label: 'Features & keys', perm: 'super' },
    { href: '/templates', label: 'Starter templates', perm: 'super' },
  ] },
];
const ALL = SECTIONS.flatMap((s) => s.items);

export default function Shell({ children }: { children: React.ReactNode }) {
  const me = useMe();
  const { features } = useRuntime();
  const full = usePathname();
  const path = full.startsWith(ADMIN_BASE) ? full.slice(ADMIN_BASE.length) || '/' : full;
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [dark, setDark] = useState(false);
  useEffect(() => { setDark(localStorage.getItem('dark') === '1'); }, []);
  useEffect(() => { document.documentElement.classList.toggle('dark', dark); localStorage.setItem('dark', dark ? '1' : '0'); }, [dark]);
  useEffect(() => setOpen(false), [path]);

  const allowed = (i: Item) => !i.perm || (i.perm === 'super' ? me.role === 'super_admin' : can(me, i.perm, features));
  // the longest matching menu entry decides which permission this page needs
  const current = ALL.filter((i) => i.href !== '/' && (path === i.href || path.startsWith(i.href + '/'))).sort((a, b) => b.href.length - a.href.length)[0];
  const blocked = !!current && !allowed(current);
  const switchedOff = !!current && typeof current.perm === 'string' && current.perm !== 'super' && !!TAB_FEATURE[current.perm] && !features[TAB_FEATURE[current.perm]!];

  const nav = (
    <nav className="flex flex-col gap-1 p-3">
      {SECTIONS.map((sec, k) => {
        const items = sec.items.filter(allowed);
        if (!items.length) return null;
        return (
          <div key={k} className="flex flex-col gap-1">
            {sec.title && <div className="mt-3 px-3 text-xs font-semibold uppercase text-slate-400">{sec.title}</div>}
            {items.map((n) => {
              const active = n.href === '/' ? path === '/' : path.startsWith(n.href);
              return (
                <Link key={n.href} href={adminHref(n.href)}
                  className={`rounded-lg px-3 py-2 text-sm ${active ? 'bg-brand text-white' : 'hover:bg-slate-100 dark:hover:bg-slate-700'}`}>{n.label}</Link>
              );
            })}
          </div>
        );
      })}
    </nav>
  );
  return (
    <div className="min-h-screen lg:flex">
      <aside className="hidden w-56 shrink-0 border-r border-slate-200 bg-white dark:border-slate-700 dark:bg-slate-800 lg:block">
        <div className="p-4 text-lg font-semibold">CMS</div>{nav}
      </aside>
      {open && (
        <div className="fixed inset-0 z-40 lg:hidden" onClick={() => setOpen(false)}>
          <div className="absolute inset-0 bg-black/40" />
          <aside className="cms-drawer relative h-full w-56 overflow-y-auto bg-white dark:bg-slate-800"><div className="p-4 text-lg font-semibold">CMS</div>{nav}</aside>
        </div>
      )}
      <div className="min-w-0 flex-1">
        <header className="flex items-center justify-between border-b border-slate-200 bg-white px-4 py-3 dark:border-slate-700 dark:bg-slate-800">
          <button className="btn-ghost lg:hidden" onClick={() => setOpen(true)}>☰</button>
          <Link href={adminHref('/account')} className="hidden text-sm text-slate-500 hover:underline lg:block">{me.name} · {me.role.replace('_', ' ')}</Link>
          <div className="flex gap-2">
            <button className="btn-ghost" onClick={() => setDark(!dark)}>{dark ? 'Light' : 'Dark'}</button>
            <button className="btn-ghost" onClick={async () => { await api('/auth/logout', { body: { refreshToken: localStorage.getItem('rt') } }).catch(() => undefined); tokens.clear(); router.replace(adminHref('/login')); }}>Sign out</button>
          </div>
        </header>
        <main className="cms-main p-4 md:p-6" key={path}>
          {blocked ? (
            <div className="card max-w-lg space-y-2">
              <h1 className="text-lg font-semibold">{switchedOff ? 'This feature is turned off' : 'No access to this tab'}</h1>
              <p className="text-sm text-slate-500">{switchedOff ? `"${current!.label}" is switched off. ${me.role === 'super_admin' ? 'Turn it back on in Features & keys.' : 'Ask a super admin if you need it.'}` : `Ask a super admin to give you access to "${current!.label}".`}</p>
              {switchedOff && me.role === 'super_admin' && <Link href={adminHref('/features')} className="btn">Open Features & keys</Link>}
              <Link href={adminHref()} className="btn">Back to home</Link>
            </div>
          ) : children}
        </main>
      </div>
    </div>
  );
}
