'use client';
import { Fragment, useEffect, useState } from 'react';
import { PERMISSION_INFO, PERMISSION_KEYS, PermissionKey, ROLES, defaultPermissions } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';

/** Checkboxes for the tabs a user may open, grouped as everyday content work vs technical settings. */
function Access({ value, onChange, disabled, only }: { value: PermissionKey[]; onChange: (v: PermissionKey[]) => void; disabled?: boolean; only?: PermissionKey[] }) {
  const toggle = (k: PermissionKey) => onChange(value.includes(k) ? value.filter((x) => x !== k) : [...value, k]);
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      {(['content', 'technical'] as const).filter((g) => !only || PERMISSION_KEYS.some((k) => only.includes(k) && PERMISSION_INFO[k].group === g)).map((g) => (
        <div key={g} className="space-y-2">
          <div className="text-xs font-semibold uppercase text-slate-500">{g === 'content' ? 'Content (everyday work)' : 'Technical (changes how the site works)'}</div>
          {PERMISSION_KEYS.filter((k) => PERMISSION_INFO[k].group === g && (!only || only.includes(k))).map((k) => (
            <label key={k} className="flex items-start gap-2 text-sm">
              <input type="checkbox" className="mt-1" disabled={disabled} checked={value.includes(k)} onChange={() => toggle(k)} />
              <span>
                <b>{PERMISSION_INFO[k].label}</b>
                <span className="block text-xs text-slate-500">{PERMISSION_INFO[k].description}</span>
                {PERMISSION_INFO[k].warning && <span className="block text-xs text-amber-600">⚠ {PERMISSION_INFO[k].warning}</span>}
              </span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );
}

export default function Users() {
  const me = useMe();
  const [rows, setRows] = useState<any[]>([]);
  const [open, setOpen] = useState<string | null>(null);
  const [draft, setDraft] = useState<PermissionKey[]>([]);
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [f, setF] = useState<{ name: string; email: string; password: string; role: string; permissions: PermissionKey[]; restaurantId: string }>({ name: '', email: '', password: '', role: 'admin', permissions: defaultPermissions('admin'), restaurantId: '' });
  const [err, setErr] = useState('');
  const [msg, setMsg] = useState('');
  const load = () => api('/users').then(setRows);
  useEffect(() => { load(); api('/shop-admin/restaurants').then(setRestaurants).catch(() => setRestaurants([])); }, []);

  async function create(e: React.FormEvent) {
    e.preventDefault(); setErr('');
    try {
      await api('/users', { body: { ...f, restaurantId: f.role === 'restaurant' ? f.restaurantId : undefined } });
      setF({ name: '', email: '', password: '', role: 'admin', permissions: defaultPermissions('admin'), restaurantId: '' }); load();
    } catch (e: any) { setErr(e.message); }
  }
  async function patch(id: string, body: any) { try { await api(`/users/${id}`, { method: 'PATCH', body }); load(); } catch (e: any) { alert(e.message); } }
  async function del(id: string) { if (!confirm('Delete user?')) return; try { await api(`/users/${id}`, { method: 'DELETE' }); load(); } catch (e: any) { alert(e.message); } }
  async function saveAccess(id: string) {
    await patch(id, { permissions: draft }); setMsg('Access saved. It applies immediately.'); setOpen(null); setTimeout(() => setMsg(''), 4000);
  }

  return (
    <div className="space-y-4">
      <h1 className="text-2xl font-semibold">Users & access</h1>
      <p className="text-sm text-slate-500">
        Super admins can open everything. For everyone else, choose exactly which tabs they can see and use. A new admin starts with Media library, Master data and Form entries.
      </p>
      {msg && <p className="text-sm text-green-600">{msg}</p>}

      <form onSubmit={create} className="card space-y-4">
        <div className="grid gap-3 md:grid-cols-4 md:items-end">
          <div><label className="label">Name</label><input className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
          <div><label className="label">Email</label><input className="input" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} /></div>
          <div><label className="label">Password (min 8)</label><input className="input" type="password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} /></div>
          <div><label className="label">Role</label>
            <select className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, permissions: defaultPermissions(e.target.value) })}>{ROLES.map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}</select></div>
        </div>
        {f.role === 'restaurant' && (
          <div className="max-w-sm"><label className="label">Restaurant this account belongs to</label>
            <select className="input" value={f.restaurantId} onChange={(e) => setF({ ...f, restaurantId: e.target.value })}><option value="">Choose…</option>{restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>
            <p className="mt-1 text-xs text-slate-500">They sign in at the dashboard address and see only this restaurant's orders and menu.</p></div>
        )}
        {f.role !== 'super_admin' ? (
          <div className="space-y-2"><div className="text-sm font-medium">Tab access</div><Access value={f.permissions} onChange={(permissions) => setF({ ...f, permissions })} only={f.role === 'restaurant' ? ['orders', 'menu'] : undefined} /></div>
        ) : <p className="text-sm text-amber-600">Super admins get every tab, including Users & access.</p>}
        <div className="flex items-center gap-3"><button className="btn">Add user</button>{err && <span className="text-sm text-red-600">{err}</span>}</div>
      </form>

      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Name</th><th className="th">Email</th><th className="th">Role</th><th className="th">Tabs</th><th className="th">Active</th><th className="th" /></tr></thead>
          <tbody>{rows.map((u) => (
            <Fragment key={u.id}>
              <tr className="border-t border-slate-200 dark:border-slate-700">
                <td className="td">{u.name}</td><td className="td">{u.email}</td>
                <td className="td"><select className="input !w-auto" disabled={u.id === me.id} value={u.role} onChange={(e) => patch(u.id, { role: e.target.value })}>{ROLES.map((r) => <option key={r} value={r}>{r.replace('_', ' ')}</option>)}</select></td>
                <td className="td text-xs">{u.role === 'restaurant' && <div className="font-medium">{restaurants.find((r) => r.id === u.restaurantId)?.name ?? 'No restaurant'}</div>}{u.role === 'super_admin' ? 'All' : u.permissions.length ? u.permissions.map((k: PermissionKey) => PERMISSION_INFO[k].label).join(', ') : 'None'}</td>
                <td className="td"><input type="checkbox" checked={u.active} disabled={u.id === me.id} onChange={(e) => patch(u.id, { active: e.target.checked })} /></td>
                <td className="td flex justify-end gap-2">
                  {u.role !== 'super_admin' && <button className="btn-ghost" onClick={() => { setOpen(open === u.id ? null : u.id); setDraft(u.permissions); }}>Tab access</button>}
                  <button className="btn-danger" disabled={u.id === me.id} onClick={() => del(u.id)}>Delete</button>
                </td>
              </tr>
              {open === u.id && (
                <tr><td colSpan={6} className="space-y-3 bg-slate-50 p-4 dark:bg-slate-900">
                  <Access value={draft} onChange={setDraft} only={u.role === 'restaurant' ? ['orders', 'menu'] : undefined} />
                  <div className="flex gap-2"><button className="btn" onClick={() => saveAccess(u.id)}>Save access</button><button className="btn-ghost" onClick={() => setOpen(null)}>Cancel</button></div>
                </td></tr>
              )}
            </Fragment>))}</tbody>
        </table>
      </div>
    </div>
  );
}
