'use client';
import { useCallback, useEffect, useState } from 'react';
import { OptionGroup, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
import { useMe } from '@/lib/auth';
import { Field } from '@/components/FieldEditor';
import Rupees from '@/components/Rupees';

const EMPTY = { name: '', description: '', image: '', price: 0, isVeg: true, available: true, bestseller: false, categoryId: '', options: [] as OptionGroup[] };

export default function Menu() {
  const me = useMe();
  const [restaurants, setRestaurants] = useState<any[]>([]);
  const [rid, setRid] = useState('');
  const [cats, setCats] = useState<any[]>([]);
  const [edit, setEdit] = useState<any | null>(null);
  const [newCat, setNewCat] = useState('');
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  const say = (t: string, ok = true) => { setMsg({ t, ok }); setTimeout(() => setMsg(null), 6000); };

  useEffect(() => { api('/shop-admin/restaurants').then((r) => { setRestaurants(r); if (r[0]) setRid(r[0].id); }); }, []);
  const load = useCallback(() => { if (rid) api(`/shop-admin/restaurants/${rid}/menu`).then(setCats); }, [rid]);
  useEffect(() => { load(); }, [load]);

  async function save() {
    if (!edit) return;
    try {
      const body = { name: edit.name, description: edit.description || undefined, image: edit.image || '', price: edit.price, isVeg: edit.isVeg, available: edit.available, bestseller: edit.bestseller, categoryId: edit.categoryId, options: edit.options };
      if (edit.id) await api(`/shop-admin/restaurants/${rid}/items/${edit.id}`, { method: 'PATCH', body }); else await api(`/shop-admin/restaurants/${rid}/items`, { body });
      setEdit(null); say('Saved'); load();
    } catch (e: any) { say(e.message, false); }
  }
  async function toggle(i: any) { await api(`/shop-admin/restaurants/${rid}/items/${i.id}`, { method: 'PATCH', body: { available: !i.available } }); load(); }
  async function remove(i: any) { if (confirm(`Delete "${i.name}"? Orders already placed keep their copy.`)) { await api(`/shop-admin/restaurants/${rid}/items/${i.id}`, { method: 'DELETE' }); load(); } }
  async function addCat(e: React.FormEvent) { e.preventDefault(); if (!newCat.trim()) return; try { await api(`/shop-admin/restaurants/${rid}/categories`, { body: { name: newCat } }); setNewCat(''); load(); } catch (e: any) { say(e.message, false); } }
  async function renameCat(c: any) { const name = prompt('New name for this section', c.name); if (name?.trim()) { await api(`/shop-admin/restaurants/${rid}/categories/${c.id}`, { method: 'PATCH', body: { name } }); load(); } }
  async function removeCat(c: any) { if (confirm(`Delete the section "${c.name}" and its ${c.items.length} dishes?`)) { await api(`/shop-admin/restaurants/${rid}/categories/${c.id}`, { method: 'DELETE' }); load(); } }

  const setGroup = (gi: number, patch: Partial<OptionGroup>) => setEdit({ ...edit, options: edit.options.map((g: OptionGroup, i: number) => (i === gi ? { ...g, ...patch } : g)) });
  const setChoice = (gi: number, ci: number, patch: any) => setGroup(gi, { choices: edit.options[gi].choices.map((c: any, i: number) => (i === ci ? { ...c, ...patch } : c)) });

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Menu & prices</h1>
        <div className="flex items-center gap-2">
          {msg && <span className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</span>}
          {restaurants.length > 1 && me.role !== 'restaurant' && <select className="input !w-auto" value={rid} onChange={(e) => setRid(e.target.value)}>{restaurants.map((r) => <option key={r.id} value={r.id}>{r.name}</option>)}</select>}
        </div>
      </div>
      <p className="text-sm text-slate-500">Switch a dish off when it runs out: customers see it as sold out. Prices are in rupees.</p>

      <form onSubmit={addCat} className="flex gap-2"><input className="input !w-64" placeholder="New section, e.g. Starters" value={newCat} onChange={(e) => setNewCat(e.target.value)} /><button className="btn-ghost">Add section</button></form>

      {edit && (
        <div className="card space-y-3">
          <h2 className="font-medium">{edit.id ? 'Edit dish' : 'New dish'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Name</label><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div><label className="label">Section</label><select className="input" value={edit.categoryId} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })}>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label className="label">Price</label><Rupees value={edit.price} onChange={(price) => setEdit({ ...edit, price })} /></div>
            <div><label className="label">Short description</label><input className="input" value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label">Photo</label><Field def={{ name: 'image', label: 'Photo', type: 'image' }} value={edit.image} onChange={(image) => setEdit({ ...edit, image })} /></div>
          </div>
          <div className="flex flex-wrap gap-4 text-sm">
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.isVeg} onChange={(e) => setEdit({ ...edit, isVeg: e.target.checked })} /> Vegetarian</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.available} onChange={(e) => setEdit({ ...edit, available: e.target.checked })} /> Available now</label>
            <label className="flex items-center gap-2"><input type="checkbox" checked={edit.bestseller} onChange={(e) => setEdit({ ...edit, bestseller: e.target.checked })} /> Bestseller</label>
          </div>

          <div className="space-y-2">
            <div className="text-sm font-medium">Choices (size, extras...)</div>
            {edit.options.map((g: OptionGroup, gi: number) => (
              <div key={gi} className="space-y-2 rounded-lg border border-slate-200 p-3 dark:border-slate-700">
                <div className="flex flex-wrap items-center gap-3">
                  <input className="input !w-48" placeholder="e.g. Size" value={g.name} onChange={(e) => setGroup(gi, { name: e.target.value })} />
                  <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!g.required} onChange={(e) => setGroup(gi, { required: e.target.checked })} /> Must choose</label>
                  <label className="flex items-center gap-1 text-sm"><input type="checkbox" checked={!!g.multi} onChange={(e) => setGroup(gi, { multi: e.target.checked })} /> Can pick several</label>
                  <button type="button" className="btn-danger !px-2 !py-1" onClick={() => setEdit({ ...edit, options: edit.options.filter((_: any, i: number) => i !== gi) })}>Remove</button>
                </div>
                {g.choices.map((c, ci) => (
                  <div key={ci} className="flex items-center gap-2">
                    <input className="input" placeholder="Choice" value={c.name} onChange={(e) => setChoice(gi, ci, { name: e.target.value })} />
                    <div className="w-36"><Rupees value={c.price} placeholder="extra price" onChange={(price) => setChoice(gi, ci, { price })} /></div>
                    <button type="button" className="btn-ghost !px-2" onClick={() => setGroup(gi, { choices: g.choices.filter((_, i) => i !== ci) })}>✕</button>
                  </div>
                ))}
                <button type="button" className="btn-ghost" onClick={() => setGroup(gi, { choices: [...g.choices, { name: '', price: 0 }] })}>+ Add choice</button>
              </div>
            ))}
            <button type="button" className="btn-ghost" onClick={() => setEdit({ ...edit, options: [...edit.options, { name: '', required: false, multi: false, choices: [{ name: '', price: 0 }] }] })}>+ Add a group of choices</button>
          </div>
          <div className="flex gap-2"><button className="btn" onClick={save}>Save dish</button><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}

      {cats.map((c) => (
        <div key={c.id} className="card space-y-2 p-0">
          <div className="flex items-center justify-between border-b border-slate-200 px-4 py-2 dark:border-slate-700">
            <div className="font-medium">{c.name} <span className="text-xs text-slate-400">{c.items.length} dishes</span></div>
            <div className="flex gap-2"><button className="btn-ghost" onClick={() => setEdit({ ...EMPTY, categoryId: c.id })}>+ Dish</button><button className="btn-ghost" onClick={() => renameCat(c)}>Rename</button><button className="btn-ghost text-red-600" onClick={() => removeCat(c)}>Delete</button></div>
          </div>
          {c.items.map((i: any) => (
            <div key={i.id} className="flex items-center gap-3 px-4 py-2 text-sm">
              {i.image ? <img src={i.image} alt="" className="h-10 w-10 rounded object-cover" /> : <div className="h-10 w-10 rounded bg-slate-200 dark:bg-slate-700" />}
              <span className={`h-3 w-3 rounded-sm border-2 ${i.isVeg ? 'border-green-600' : 'border-red-600'}`} title={i.isVeg ? 'Veg' : 'Non-veg'} />
              <div className="min-w-0 flex-1"><div className={`truncate ${i.available ? '' : 'text-slate-400 line-through'}`}>{i.name}{i.bestseller && ' ⭐'}</div><div className="text-xs text-slate-500">{formatMoney(i.price)}{i.options.length > 0 && ` · ${i.options.length} choice group${i.options.length > 1 ? 's' : ''}`}</div></div>
              <label className="flex items-center gap-1 text-xs"><input type="checkbox" checked={i.available} onChange={() => toggle(i)} /> In stock</label>
              <button className="btn-ghost" onClick={() => setEdit({ ...EMPTY, ...i, description: i.description ?? '', image: i.image ?? '' })}>Edit</button>
              <button className="btn-ghost text-red-600" onClick={() => remove(i)}>Delete</button>
            </div>
          ))}
          {c.items.length === 0 && <p className="px-4 pb-3 text-sm text-slate-500">No dishes yet.</p>}
        </div>
      ))}
      {cats.length === 0 && rid && <p className="text-sm text-slate-500">Add a section (like Starters or Biryani) to begin.</p>}
    </div>
  );
}
