'use client';
import { useEffect, useState } from 'react';
import { BookingSettings, DEFAULT_BOOKING_SETTINGS, OpeningHours, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import HoursEditor from '@/components/HoursEditor';
import Rupees from '@/components/Rupees';
import { ImageInput } from '@/components/FieldEditor';
const WEEKDAYS = ['mon', 'tue', 'wed', 'thu', 'fri'];
const blank = () => ({ name: '', description: '', image: '', durationMin: 30, price: 0, capacity: 1, active: true, hours: Object.fromEntries(WEEKDAYS.map((d) => [d, [{ open: '09:00', close: '17:00' }]])) as OpeningHours });
/** Things people can book, with their weekly hours. Booking rules (notice, confirmation) are in the box at the top for the super admin. */
export default function Services() {
  const sa = useMe().role === 'super_admin';
  const [rows, setRows] = useState<any[]>([]); const [edit, setEdit] = useState<any | null>(null); const [errs, setErrs] = useState<string[]>([]);
  const [cfg, setCfg] = useState<BookingSettings>(DEFAULT_BOOKING_SETTINGS); const [cfgMsg, setCfgMsg] = useState('');
  const load = () => api('/bookings-admin/services').then(setRows);
  useEffect(() => { load(); if (sa) api('/settings/bookings').then(setCfg); }, [sa]);
  async function save() {
    setErrs([]);
    const { id, _count, slug, createdAt, updatedAt, ...body } = edit;
    try { if (id) await api(`/bookings-admin/services/${id}`, { method: 'PATCH', body }); else await api('/bookings-admin/services', { body }); setEdit(null); load(); }
    catch (e: any) { setErrs(String(e.message).split('. ')); }
  }
  async function del(s: any) { if (confirm(`Delete "${s.name}"?`)) try { await api(`/bookings-admin/services/${s.id}`, { method: 'DELETE' }); load(); } catch (e: any) { alert(e.message); } }
  async function saveCfg() { try { setCfg(await api('/settings/bookings', { method: 'PUT', body: cfg })); setCfgMsg('Saved'); } catch (e: any) { setCfgMsg(e.message); } setTimeout(() => setCfgMsg(''), 5000); }
  const n = (k: keyof BookingSettings, label: string, help?: string) => <div><label className="label">{label}</label><input className="input" type="number" min={0} value={cfg[k] as number} onChange={(e) => setCfg({ ...cfg, [k]: Number(e.target.value) })} />{help && <p className="mt-1 text-xs text-slate-500">{help}</p>}</div>;
  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold">Bookable services</h1><button className="btn" onClick={() => { setErrs([]); setEdit(blank()); }}>Add service</button></div>
      {sa && (
        <div className="card space-y-3">
          <h2 className="font-medium">Booking rules</h2>
          <div className="grid gap-3 sm:grid-cols-3">
            {n('leadMinutes', 'Minimum notice (minutes)', 'Nobody can book a slot starting sooner than this')}
            {n('maxDaysAhead', 'How many days ahead')}
            {n('cancelHoursBefore', 'Customers can cancel until (hours before)')}
            {n('maxActivePerCustomer', 'Upcoming bookings per customer')}
            <div><label className="label">Time zone</label><input className="input" value={cfg.timezone} onChange={(e) => setCfg({ ...cfg, timezone: e.target.value })} /></div>
            <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={cfg.autoConfirm} onChange={(e) => setCfg({ ...cfg, autoConfirm: e.target.checked })} /> Confirm bookings automatically</label>
          </div>
          <div className="flex items-center gap-3"><button className="btn" onClick={saveCfg}>Save rules</button>{cfgMsg && <span className="text-sm">{cfgMsg}</span>}</div>
        </div>
      )}
      {edit && (
        <div className="card space-y-3">
          <h2 className="font-semibold">{edit.id ? 'Edit service' : 'New service'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Name</label><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div><label className="label">Picture</label><ImageInput value={edit.image ?? ''} onChange={(v) => setEdit({ ...edit, image: v })} /></div>
            <div className="sm:col-span-2"><label className="label">Description</label><textarea className="input" rows={3} value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
            <div><label className="label">Length of one booking (minutes)</label><input className="input" type="number" min={5} value={edit.durationMin} onChange={(e) => setEdit({ ...edit, durationMin: Number(e.target.value) })} /></div>
            <div><label className="label">Price</label><Rupees value={edit.price} onChange={(v) => setEdit({ ...edit, price: v })} /></div>
            <div><label className="label">People/bookings per slot</label><input className="input" type="number" min={1} value={edit.capacity} onChange={(e) => setEdit({ ...edit, capacity: Number(e.target.value) })} /></div>
            <label className="flex items-center gap-2 self-end text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> Bookable (shown on the website)</label>
          </div>
          <div><div className="label">Weekly hours (slots start at opening time, one after another)</div><HoursEditor value={edit.hours} onChange={(h) => setEdit({ ...edit, hours: h })} /></div>
          {errs.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-red-600">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="flex gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Service</th><th className="th">Length</th><th className="th">Price</th><th className="th">Per slot</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>
            {rows.map((s) => (
              <tr key={s.id} className="border-t border-slate-200 dark:border-slate-700">
                <td className="td font-medium">{s.name}<div className="text-xs text-slate-500">/book/{s.slug}</div></td><td className="td">{s.durationMin} min</td><td className="td">{s.price ? formatMoney(s.price) : 'Free'}</td><td className="td">{s.capacity}</td><td className="td">{s.active ? 'Bookable' : 'Off'}</td>
                <td className="td flex justify-end gap-2"><button className="btn-ghost" onClick={() => { setErrs([]); setEdit({ ...s, image: s.image ?? '', description: s.description ?? '' }); }}>Edit</button><button className="btn-danger" onClick={() => del(s)}>Delete</button></td>
              </tr>))}
            {rows.length === 0 && <tr><td className="td text-slate-500" colSpan={6}>No services yet.</td></tr>}
          </tbody>
        </table>
      </div>
    </div>
  );
}
