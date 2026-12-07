'use client';
import { useCallback, useEffect, useState } from 'react';
import { OptionGroup, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
import Rupees from '@/components/Rupees';
import OptionsEditor from '@/components/OptionsEditor';
import { ImageInput } from '@/components/FieldEditor';
const blank = () => ({ name: '', description: '', image: '', images: [] as string[], price: 0, comparePrice: null as number | null, stock: null as number | null, sku: '', categoryId: '', featured: false, active: true, options: [] as OptionGroup[] });
/** Products and their categories. Stock left empty means "not tracked" (always available). */
export default function Products() {
  const [data, setData] = useState<{ items: any[]; total: number } | null>(null); const [cats, setCats] = useState<any[]>([]);
  const [q, setQ] = useState(''); const [page, setPage] = useState(1);
  const [edit, setEdit] = useState<any | null>(null); const [errs, setErrs] = useState<string[]>([]); const [newCat, setNewCat] = useState('');
  const load = useCallback(() => api(`/store-admin/products?page=${page}&pageSize=25${q ? `&q=${encodeURIComponent(q)}` : ''}`).then(setData), [q, page]);
  const loadCats = () => api('/store-admin/categories').then(setCats);
  useEffect(() => { load(); }, [load]); useEffect(() => { loadCats(); }, []);
  async function save() {
    setErrs([]);
    const body = { name: edit.name, description: edit.description, image: edit.image || '', images: edit.images, price: edit.price, comparePrice: edit.comparePrice || null, stock: edit.stock, sku: edit.sku, categoryId: edit.categoryId || null, featured: edit.featured, active: edit.active, options: edit.options };
    try { if (edit.id) await api(`/store-admin/products/${edit.id}`, { method: 'PATCH', body }); else await api('/store-admin/products', { body }); setEdit(null); load(); }
    catch (e: any) { setErrs(String(e.message).split('. ')); }
  }
  async function del(p: any) { if (confirm(`Delete "${p.name}"? Past orders keep their own copy.`)) { await api(`/store-admin/products/${p.id}`, { method: 'DELETE' }); load(); } }
  async function addCat() { if (!newCat.trim()) return; try { await api('/store-admin/categories', { body: { name: newCat } }); setNewCat(''); loadCats(); } catch (e: any) { alert(e.message); } }
  async function delCat(c: any) { if (confirm(`Delete category "${c.name}"? Its products stay, without a category.`)) { await api(`/store-admin/categories/${c.id}`, { method: 'DELETE' }); loadCats(); load(); } }
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="text-2xl font-semibold">Products</h1>
        <div className="flex gap-2"><input className="input" placeholder="Search" aria-label="Search" value={q} onChange={(e) => { setQ(e.target.value); setPage(1); }} /><button className="btn" onClick={() => { setErrs([]); setEdit(blank()); }}>Add product</button></div>
      </div>
      <div className="card flex flex-wrap items-center gap-2">
        <span className="text-sm font-medium">Categories:</span>
        {cats.map((c) => <span key={c.id} className="flex items-center gap-1 rounded-full bg-slate-100 px-3 py-1 text-sm dark:bg-slate-800">{c.name} ({c._count.products})<button aria-label={`Delete ${c.name}`} className="text-slate-400 hover:text-red-600" onClick={() => delCat(c)}>×</button></span>)}
        <input className="input !w-40" placeholder="New category" aria-label="New category" value={newCat} onChange={(e) => setNewCat(e.target.value)} onKeyDown={(e) => e.key === 'Enter' && addCat()} /><button className="btn-ghost" onClick={addCat}>Add</button>
      </div>
      {edit && (
        <div className="card space-y-3">
          <h2 className="font-semibold">{edit.id ? 'Edit product' : 'New product'}</h2>
          <div className="grid gap-3 sm:grid-cols-2">
            <div><label className="label">Name</label><input className="input" value={edit.name} onChange={(e) => setEdit({ ...edit, name: e.target.value })} /></div>
            <div><label className="label">Category</label><select className="input" value={edit.categoryId ?? ''} onChange={(e) => setEdit({ ...edit, categoryId: e.target.value })}><option value="">None</option>{cats.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select></div>
            <div><label className="label">Price</label><Rupees value={edit.price} onChange={(v) => setEdit({ ...edit, price: v })} /></div>
            <div><label className="label">Old price (shown struck through, optional)</label><Rupees value={edit.comparePrice} onChange={(v) => setEdit({ ...edit, comparePrice: v || null })} /></div>
            <div><label className="label">Stock (leave empty if you do not count it)</label><input className="input" type="number" min={0} value={edit.stock ?? ''} onChange={(e) => setEdit({ ...edit, stock: e.target.value === '' ? null : Number(e.target.value) })} /></div>
            <div><label className="label">SKU / code (optional)</label><input className="input" value={edit.sku ?? ''} onChange={(e) => setEdit({ ...edit, sku: e.target.value })} /></div>
            <div className="sm:col-span-2"><label className="label">Description</label><textarea className="input" rows={4} value={edit.description ?? ''} onChange={(e) => setEdit({ ...edit, description: e.target.value })} /></div>
            <div><label className="label">Main picture</label><ImageInput value={edit.image ?? ''} onChange={(v) => setEdit({ ...edit, image: v })} /></div>
            <div><label className="label">More pictures</label>
              {edit.images.map((im: string, i: number) => <div key={i} className="mb-1 flex gap-1"><div className="flex-1"><ImageInput value={im} onChange={(v) => setEdit({ ...edit, images: edit.images.map((x: string, j: number) => (j === i ? v : x)) })} /></div><button type="button" className="btn-ghost" aria-label="Remove picture" onClick={() => setEdit({ ...edit, images: edit.images.filter((_: string, j: number) => j !== i) })}>✕</button></div>)}
              <button type="button" className="btn-ghost" onClick={() => setEdit({ ...edit, images: [...edit.images, ''] })}>+ Add picture</button></div>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.featured} onChange={(e) => setEdit({ ...edit, featured: e.target.checked })} /> Featured (shown first)</label>
            <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={edit.active} onChange={(e) => setEdit({ ...edit, active: e.target.checked })} /> On sale (shown on the website)</label>
          </div>
          <OptionsEditor value={edit.options} onChange={(options) => setEdit({ ...edit, options })} />
          {errs.length > 0 && <ul role="alert" className="list-disc pl-5 text-sm text-red-600">{errs.map((e) => <li key={e}>{e}</li>)}</ul>}
          <div className="flex gap-2"><button className="btn" onClick={save}>Save</button><button className="btn-ghost" onClick={() => setEdit(null)}>Cancel</button></div>
        </div>
      )}
      <div className="card overflow-x-auto p-0">
        <table className="w-full">
          <thead><tr><th className="th">Product</th><th className="th">Price</th><th className="th">Stock</th><th className="th">Status</th><th className="th" /></tr></thead>
          <tbody>
            {(data?.items ?? []).map((p) => (
              <tr key={p.id} className="border-t border-slate-200 dark:border-slate-700">
                <td className="td font-medium">{p.name}{p.featured && ' ⭐'}<div className="text-xs text-slate-500">{p.category?.name ?? 'No category'}{p.options.length > 0 && ` · ${p.options.length} choice group${p.options.length > 1 ? 's' : ''}`}</div></td>
                <td className="td">{formatMoney(p.price)}</td><td className={`td ${p.stock === 0 ? 'text-red-600' : ''}`}>{p.stock === null ? 'Not counted' : p.stock}</td><td className="td">{p.active ? 'On sale' : 'Hidden'}</td>
                <td className="td flex justify-end gap-2"><button className="btn-ghost" onClick={() => { setErrs([]); setEdit({ ...blank(), ...p, categoryId: p.categoryId ?? '', description: p.description ?? '', image: p.image ?? '', sku: p.sku ?? '' }); }}>Edit</button><button className="btn-danger" onClick={() => del(p)}>Delete</button></td>
              </tr>))}
            {data && data.items.length === 0 && <tr><td className="td text-slate-500" colSpan={5}>No products yet.</td></tr>}
          </tbody>
        </table>
      </div>
      {data && data.total > 25 && <div className="flex items-center gap-2 text-sm"><button className="btn-ghost" disabled={page <= 1} onClick={() => setPage(page - 1)}>Previous</button><span>Page {page} of {Math.ceil(data.total / 25)}</span><button className="btn-ghost" disabled={page * 25 >= data.total} onClick={() => setPage(page + 1)}>Next</button></div>}
    </div>
  );
}
