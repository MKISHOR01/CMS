'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { PERMISSION_INFO, PermissionKey } from '@cms/shared';
import { api } from '@/lib/api';
import { can, useMe, useRuntime } from '@/lib/auth';
import { adminHref } from '@/lib/paths';

const TABS: { key: PermissionKey; href: string; title: string; text: string }[] = [
  { key: 'orders', href: '/orders', title: 'Orders', text: 'Accept and prepare incoming orders.' },
  { key: 'menu', href: '/menu', title: 'Menu & prices', text: 'Change dishes, prices and what is in stock.' },
  { key: 'restaurants', href: '/restaurants', title: 'Restaurants & cuisines', text: 'Add restaurants, hours and delivery areas.' },
  { key: 'customers', href: '/customers', title: 'Customers', text: 'See who has signed up.' },
  { key: 'content', href: '/content', title: 'Edit page content', text: 'Change text, images and carousel slides, then publish.' },
  { key: 'analytics', href: '/analytics', title: 'Analytics', text: 'See page views, taps and form results.' },
  { key: 'approvals', href: '/approvals', title: 'Approvals', text: 'Review changes people want to publish.' },
  { key: 'push', href: '/push', title: 'Push notifications', text: 'Send a message to the mobile app.' },
  { key: 'media', href: '/media', title: 'Upload images', text: 'Add new pictures and reuse them anywhere on the site.' },
  { key: 'master', href: '/master', title: 'Add or update data', text: 'Manage lists such as categories, countries or departments.' },
  { key: 'submissions', href: '/submissions', title: 'Form entries', text: 'See what visitors sent, update details and track follow-up.' },
  { key: 'screens', href: '/screens', title: 'Edit screens', text: PERMISSION_INFO.screens.description },
  { key: 'forms', href: '/forms', title: 'Form builder', text: PERMISSION_INFO.forms.description },
  { key: 'layout', href: '/layout-settings', title: 'Header & footer', text: PERMISSION_INFO.layout.description },
  { key: 'theme', href: '/theme', title: 'Theme & colors', text: PERMISSION_INFO.theme.description },
  { key: 'datasources', href: '/datasources', title: 'Data sources', text: PERMISSION_INFO.datasources.description },
  { key: 'logs', href: '/logs', title: 'Logs', text: PERMISSION_INFO.logs.description },
  { key: 'settings', href: '/settings', title: 'Site settings', text: PERMISSION_INFO.settings.description },
];

export default function Dashboard() {
  const me = useMe();
  const { features } = useRuntime();
  const [fresh, setFresh] = useState(0);
  const [waiting, setWaiting] = useState(0);
  useEffect(() => {
    if (can(me, 'submissions', features)) api('/forms').then((r: any[]) => setFresh(r.reduce((n, f) => n + (f.newSubmissions ?? 0), 0))).catch(() => undefined);
    if (can(me, 'approvals', features)) api('/approvals?status=pending').then((r: any[]) => setWaiting(r.length)).catch(() => undefined);
  }, [me]);
  const mine = TABS.filter((t) => can(me, t.key, features));
  return (
    <div className="space-y-4">
      <div>
        <h1 className="text-2xl font-semibold">Welcome, {me.name}</h1>
        <p className="text-sm text-slate-500">{mine.length ? 'What would you like to do?' : 'You have no tabs yet. Ask a super admin to give you access.'}</p>
      </div>
      {fresh > 0 && (
        <Link href={adminHref('/submissions')} className="card flex items-center justify-between border-brand">
          <span><b>{fresh}</b> new form {fresh === 1 ? 'entry' : 'entries'} waiting</span><span className="btn">View</span>
        </Link>
      )}
      {waiting > 0 && (
        <Link href={adminHref('/approvals')} className="card flex items-center justify-between border-amber-400">
          <span><b>{waiting}</b> publish {waiting === 1 ? 'request is' : 'requests are'} waiting for your review</span><span className="btn">Review</span>
        </Link>
      )}
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {mine.map((t) => (
          <Link key={t.key} href={adminHref(t.href)} className="card transition hover:border-brand">
            <div className="font-medium">{t.title}</div>
            <div className="mt-1 text-sm text-slate-500">{t.text}</div>
          </Link>
        ))}
      </div>
    </div>
  );
}
