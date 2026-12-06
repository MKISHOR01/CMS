'use client';
import Link from 'next/link';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';
import { adminHref } from '@/lib/paths';

export default function SubmissionForms() {
  const [rows, setRows] = useState<any[]>([]);
  useEffect(() => { api('/forms').then(setRows); }, []);
  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Form entries</h1>
      <p className="text-sm text-slate-500">Pick a form to see what visitors sent.</p>
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
        {rows.map((r) => (
          <Link key={r.id} href={adminHref(`/submissions/${r.id}`)} className="card transition hover:border-brand">
            <div className="flex items-center justify-between">
              <div className="font-medium">{r.name}</div>
              {r.newSubmissions > 0 && <span className="rounded-full bg-brand px-2 py-0.5 text-xs text-white">{r.newSubmissions} new</span>}
            </div>
            <div className="mt-1 text-sm text-slate-500">{r._count.submissions} entries{r.enabled ? '' : ' · form disabled'}</div>
          </Link>
        ))}
        {rows.length === 0 && <p className="text-sm text-slate-500">No forms yet.</p>}
      </div>
    </div>
  );
}
