'use client';
import { useEffect, useState } from 'react';
import { api } from '@/lib/api';

export default function Analytics() {
  const [days, setDays] = useState(30);
  const [d, setD] = useState<any>(null);
  useEffect(() => { setD(null); api(`/analytics/summary?days=${days}`).then(setD); }, [days]);
  if (!d) return <p className="text-sm text-slate-500">Loading…</p>;
  const max = Math.max(1, ...d.daily.map((x: any) => x.views));
  const stat = (label: string, value: string | number, hint?: string) => (
    <div className="card"><div className="text-sm text-slate-500">{label}</div><div className="text-3xl font-bold">{value}</div>{hint && <div className="text-xs text-slate-400">{hint}</div>}</div>
  );
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Analytics</h1>
        <div className="flex gap-2">{[7, 30, 90].map((n) => <button key={n} className={days === n ? 'btn' : 'btn-ghost'} onClick={() => setDays(n)}>Last {n} days</button>)}</div>
      </div>
      <p className="text-sm text-slate-500">Counts only. No names, IP addresses or device ids are stored.</p>

      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {stat('Page views', d.totals.views, `Web ${d.platforms.web} · App ${d.platforms.mobile}`)}
        {stat('Taps and clicks', d.totals.clicks, `${d.totals.clickRate}% of views`)}
        {stat('Form entries', d.totals.formEntries)}
        {stat('Pages with views', d.screens.filter((s: any) => s.views > 0).length)}
      </div>

      <div className="card">
        <div className="mb-2 font-medium">Views per day</div>
        <div className="flex h-36 items-end gap-[2px]" role="img" aria-label="Bar chart of page views per day">
          {d.daily.map((x: any) => (
            <div key={x.day} className="group relative flex-1" title={`${x.day}: ${x.views} views, ${x.clicks} clicks`}>
              <div className="w-full rounded-t bg-brand" style={{ height: `${(x.views / max) * 100}%`, minHeight: x.views ? 2 : 0 }} />
            </div>
          ))}
        </div>
        <div className="mt-1 flex justify-between text-xs text-slate-400"><span>{d.daily[0].day}</span><span>{d.daily[d.daily.length - 1].day}</span></div>
      </div>

      <div className="grid gap-4 xl:grid-cols-2">
        <div className="card overflow-x-auto p-0">
          <div className="p-3 font-medium">Pages</div>
          <table className="w-full"><thead><tr><th className="th">Page</th><th className="th">Views</th><th className="th">Clicks</th></tr></thead>
            <tbody>{d.screens.map((s: any) => <tr key={s.screenKey} className="border-t border-slate-200 dark:border-slate-700"><td className="td">{s.name}</td><td className="td">{s.views}</td><td className="td">{s.clicks}</td></tr>)}
              {d.screens.length === 0 && <tr><td className="td text-slate-500" colSpan={3}>No data yet.</td></tr>}</tbody></table>
        </div>
        <div className="card overflow-x-auto p-0">
          <div className="p-3 font-medium">Most tapped</div>
          <table className="w-full"><thead><tr><th className="th">What</th><th className="th">Where</th><th className="th">Taps</th></tr></thead>
            <tbody>{d.items.map((i: any, k: number) => <tr key={k} className="border-t border-slate-200 dark:border-slate-700"><td className="td">{i.label}</td><td className="td text-xs text-slate-500">{i.screen} · {i.widget}</td><td className="td">{i.clicks}</td></tr>)}
              {d.items.length === 0 && <tr><td className="td text-slate-500" colSpan={3}>No taps yet.</td></tr>}</tbody></table>
        </div>
      </div>

      <div className="card overflow-x-auto p-0">
        <div className="p-3 font-medium">Forms</div>
        <table className="w-full"><thead><tr><th className="th">Form</th><th className="th">Entries in this period</th></tr></thead>
          <tbody>{d.forms.map((f: any) => <tr key={f.key} className="border-t border-slate-200 dark:border-slate-700"><td className="td">{f.name}</td><td className="td">{f.entries}</td></tr>)}
            {d.forms.length === 0 && <tr><td className="td text-slate-500" colSpan={2}>No forms.</td></tr>}</tbody></table>
      </div>
    </div>
  );
}
