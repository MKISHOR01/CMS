'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { adminHref } from '@/lib/paths';

export default function ContentPages() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api('/screens').then(setRows); }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Page content</h1>
      <p className="text-sm text-slate-500">Choose a page to change its text, images and carousel slides.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((s) => (
          <Link key={s.id} href={adminHref(`/content/${s.id}`)} className="card transition hover:border-brand">
            <div className="flex items-center justify-between">
              <div className="font-medium">{s.name}</div>
              <span className={`rounded px-2 py-0.5 text-xs ${s.publishedVersion ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-700'}`}>
                {s.publishedVersion ? 'Live' : 'Not published'}
              </span>
            </div>
            <div className="mt-1 text-sm text-slate-500">{s._count.widgets} sections · /{s.key}</div>
          </Link>
        ))}
        {rows.length === 0 && <p className="text-sm text-slate-500">No pages yet.</p>}
      </div>
    </div>
  );
}
