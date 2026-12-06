'use client';
import Link from 'next/link';
import { useCallback, useEffect, useState } from 'react';
import { ALWAYS_OPEN, DAYS, Day, OpeningHours, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
import { adminHref } from '@/lib/paths';
import { Field } from '@/components/FieldEditor';
import Rupees from '@/components/Rupees';

const DAY_LABEL: Record<Day, string> = { mon: 'Monday', tue: 'Tuesday', wed: 'Wednesday', thu: 'Thursday', fri: 'Friday', sat: 'Saturday', sun: 'Sunday' };
const ORDER: Day[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
const BLANK = { name: '', description: '', image: '', cuisines: [] as string[], isVeg: false, address: '', city: '', lat: null as number | null, lng: null as number | null, phone: '', openingHours: { ...ALWAYS_OPEN } as OpeningHours, prepMinutes: 25, costForTwo: 30000, minOrder: 0, deliveryRadiusKm: 8, active: true, acceptingOrders: true };

export default function Restaurants() {
  const [rows, setRows] = useState<any[]>([]);
  const [cuisines, setCuisines] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const [cuisineDraft, setCuisineDraft] = useState({ name: '', image: '' });
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const say = (t: string, ok = true) => { setMsg({ t, ok }); setTimeout(() => setMsg(null), 6000); };
  const load = useCallback(() => { api('/shop-admin/restaurants').then(setRows); api('/shop-admin/cuisines').then(setCuisines); }, []);
  useEffect(() => { load(); }, [load]);

  async function save() {
    try {
      const { id, _count, createdAt, updatedAt, rating, ratingCount, slug, ...rest } = edit;
      const body = { ...rest, phone: rest.phone || undefined, image: rest.image || '', ...(id ? { slug } : {}) };
      if (id) await api(`/shop-admin/restaurants/${id}`, { method: 'PATCH', body }); else await api('/shop-admin/restaurants', { body });
      setEdit(null); say('Saved'); load();
    } catch (e: any) { say(e.message, false); }
  }
  async function remove(r: any) {
    if (!confirm(`Delete "${r.name}"? This also deletes its menu.`)) return;
    try { await api(`/shop-admin/restaurants/${r.id}`, { method: 'DELETE' }); load(); } catch (e: any) { say(e.message, false); }
  }
  function locate() {
    if (!navigator.geolocation) return say('This browser cannot share a location', false);
    navigator.geolocation.getCurrentPosition((p) => setEdit((x: any) => ({ ...x, lat: Number(p.coords.latitude.toFixed(6)), lng: Number(p.coords.longitude.toFixed(6)) })), () => say('Location was not shared', false));
  }
  const setDay = (d: Day, ranges: { open: string; close: string }[]) => setEdit({ ...edit, openingHours: { ...edit.openingHours, [d]: ranges } });
  const toggleCuisine = (n: string) => setEdit({ ...edit, cuisines: edit.cuisines.includes(n) ? edit.cuisines.filter((c: string) => c !== n) : [...edit.cuisines, n] });
  async function addCuisine(e: React.FormEvent) {
    e.preventDefault();
    try { await api('/shop-admin/cuisines', { body: { name: cuisineDraft.name, image: cuisineDraft.image || undefined } }); setCuisineDraft({ name: '', image: '' }); load(); } catch (e: any) { say(e.message, false); }
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Restaurants</h1>
        <div className="flex items-center gap-2">{msg && <span className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</span>}<button className="btn" onClick={() => setEdit({ ...BLANK })}>+ New restaurant</button></div>
      </div>

      {edit && (
        <div className="card space-y-4">
          <h2 className="font-medium">{edit.id ? `Edit ${edit.name}` : 'New restaurant'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Name</label><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            {edit.id && <div><label className="label">Web address name</label><input className="input" value={edit.slug} onChange={(e) => setEdit({ ...edit, slug: e.target.value })} /></div>}
            <div className="sm:col-span-2"><label className="label">About</label><input className="input" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label">Photo</label><Field def={{ name: 'image', label: 'Photo', type: 'image' }} value={edit.image} onChange={(image) => setEdit({ ...edit, image })} /></div>
            <div><label className="label">Address</label><input className="input" value={edit.address} onChange={(e) => setEdit({ ...edit, address: e.target.value })} /></div>
            <div><label className="label">City</label><input className="input" value={edit.city} onChange={(e) => setEdit({ ...edit, city: e.target.value })} /></div>
            <div><label className="label">Phone</label><input className="input" value={edit.phone ?? ''} onChange={(e) => setEdit({ ...edit, phone: e.target.value })} /></div>
            <div className="grid grid-cols-[1fr_1fr_auto] items-end gap-2">
              <div><label className="label">Latitude</label><input className="input" type="number" step="any" value={edit.lat ?? ''} onChange={(e) => setEdit({ ...edit, lat: e.target.value === '' ? null : Number(e.target.value) })} /></div>
              <div><label className="label">Longitude</label><input className="input" type="number" step="any" value={edit.lng ?? ''} onChange={(e) => setEdit({ ...edit, lng: e.target.value === '' ? null : Number(e.target.value) })} /></div>
              <button type="button" className="btn-ghost" onClick={locate}>Use my location</button>
            </div>
            <div><label className="label">Usual preparation time (minutes)</label><input className="input" type="number" min={5} max={180} value={edit.prepMinutes} onChange={(e) => setEdit({ ...edit, prepMinutes: Number(e.target.value) })} /></div>
            <div><label className="label">Delivers up to (km)</label><input className="input" type="number" step="0.5" min={0.5} max={50} value={edit.deliveryRadiusKm} onChange={(e) => setEdit({ ...edit, deliveryRadiusKm: Number(e.target.value) })} /></div>
            <div><label className="label">Cost for two</label><Rupees value={edit.costForTwo} onChange={(costForTwo) => setEdit({ ...edit, costForTwo })} /></div>
            <div><label className="label">Smallest order</label><Rupees value={edit.minOrder} onChange={(minOrder) => setEdit({ ...edit, minOrder })} /></div>
          </div>
          <p className="text-xs text-slate-500">Without a location, delivery distance cannot be worked out: customers are charged only the base delivery fee and the range is not checked.</p>

          <div><div className="label">Cuisines</div>
            <div className="flex flex-wrap gap-2">
              {Array.from(new Set([...cuisines.map((c) => c.name), ...edit.cuisines])).map((n: string) => (
                <label key={n} className={`cursor-pointer rounded-full border px-3 py-1 text-sm ${edit.cuisines.includes(n) ? 'border-brand bg-brand text-white' : 'border-slate-300 dark:border-slate-600'}`}>
                  <input type="checkbox" className="hidden" checked={edit.cuisines.includes(n)} onChange={() => toggleCuisine(n)} />{n}
                </label>
              ))}
              {cuisines.length === 0 && <span className="text-sm text-slate-500">Add cuisines below first.</span>}
            </div>
          </div>

          <div className="space-y-2"><div className="label">Opening hours</div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={JSON.stringify(edit.openingHours) === JSON.stringify(ALWAYS_OPEN)} onChange={(e) => setEdit({ ...edit, openingHours: e.target.checked ? { ...ALWAYS_OPEN } : Object.fromEntries(DAYS.map((d) => [d, [{ open: '10:00', close: '22:00' }]])) })} /> Open all day, every day</label>
            {ORDER.map((d) => {
              const ranges = edit.openingHours[d] ?? [];
              return (
                <div key={d} className="flex flex-wrap items-center gap-2 text-sm">
                  <span className="w-24">{DAY_LABEL[d]}</span>
                  {ranges.length === 0 && <span className="text-slate-400">Closed</span>}
                  {ranges.map((r: any, i: number) => (
                    <span key={i} className="flex items-center gap-1">
                      <input className="input !w-28" type="time" value={r.open} onChange={(e) => setDay(d, ranges.map((x: any, k: number) => (k === i ? { ...x, open: e.target.value } : x)))} />–
                      <input className="input !w-28" type="time" value={r.close} onChange={(e) => setDay(d, ranges.map((x: any, k: number) => (k === i ? { ...x, close: e.target.value } : x)))} />
                      <button type="button" className="btn-ghost !px-2" onClick={() => setDay(d, ranges.filter((_: any, k: number) => k !== i))}>✕</button>
                    </span>
                  ))}
                  <button type="button" className="btn-ghost !px-2 !py-1" onClick={() => setDay(d, [...ranges, { open: '10:00', close: '22:00' }])}>+ hours</button>
                </div>
              );
            })}
            <p className="text-xs text-slate-500">A closing time earlier than the opening time means it stays open past midnight (for example 18:00 to 02:00). Times are in {'Asia/Kolkata'} unless changed in Shop settings.</p>
          </div>

          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.isVeg} onChange={(e) => setEdit({ ...edit, isVeg: e.target.checked })} /> Pure vegetarian</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Listed on the site</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.acceptingOrders} onChange={(e) => setEdit({ ...edit, acceptingOrders: e.target.checked })} /> Taking orders</label>
          </div>
          <div className="flex gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Restaurant</th><th className="th">Cuisines</th><th className="th">Dishes</th><th className="th">Orders</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>{rows.map((r) => (
            <tr key={r.id} className="border-t border-slate-200 dark:border-slate-700">
              <td className="td"><div className="font-medium">{r.name}</div><div className="text-xs text-slate-500">/restaurant/{r.slug} · {formatMoney(r.costForTwo)} for two</div></td>
              <td className="td text-xs">{r.cuisines.join(', ')}</td><td className="td">{r._count.items}</td><td className="td">{r._count.orders}</td>
              <td className="td text-xs">{r.active ? 'Listed' : 'Hidden'} · {r.acceptingOrders ? 'taking orders' : 'paused'}</td>
              <td className="td flex justify-end gap-2">
                <Link className="btn-ghost" href={adminHref('/menu')}>Menu</Link>
                <button className="btn-ghost" onClick={() => setEdit({ ...BLANK, ...r, phone: r.phone ?? '', description: r.description ?? '', image: r.image ?? '' })}>Edit</button>
                <button className="btn-danger" onClick={() => remove(r)}>Delete</button>
              </td>
            </tr>))}
            {rows.length === 0 && <tr><td className="td text-slate-500" colSpan={6}>No restaurants yet.</td></tr>}</tbody>
        </table>
      </div>

      <div className="card space-y-3">
        <h2 className="font-medium">Cuisines</h2>
        <p className="text-sm text-slate-500">The round pictures in "What's on your mind?". Customers tap one to see those restaurants.</p>
        <form onSubmit={addCuisine} className="flex flex-wrap items-end gap-2">
          <div><label className="label">Name</label><input className="input !w-48" value={cuisineDraft.name} onChange={(e) => setCuisineDraft({ ...cuisineDraft, name: e.target.value })} /></div>
          <div className="min-w-64 flex-1"><label className="label">Picture</label><Field def={{ name: 'i', label: 'Picture', type: 'image' }} value={cuisineDraft.image} onChange={(image) => setCuisineDraft({ ...cuisineDraft, image })} /></div>
          <button className="btn">Add</button>
        </form>
        <div className="flex flex-wrap gap-3">
          {cuisines.map((c) => (
            <div key={c.id} className="flex items-center gap-2 rounded-full border border-slate-200 py-1 pl-1 pr-3 text-sm dark:border-slate-700">
              {c.image ? <img src={c.image} alt="" className="h-8 w-8 rounded-full object-cover" /> : <span className="h-8 w-8 rounded-full bg-slate-200 dark:bg-slate-700" />}{c.name}
              <button className="text-red-600" title="Remove" onClick={async () => { await api(`/shop-admin/cuisines/${c.id}`, { method: 'DELETE' }); load(); }}>✕</button>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
