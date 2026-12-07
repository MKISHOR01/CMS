'use client';
import { useEffect, useState } from 'react';
import { DEFAULT_STORE_SETTINGS, PAYMENT_METHODS, PaymentMethodKey, StoreSettings } from '@cms/shared';
import { api } from '@/lib/api';
import Rupees from '@/components/Rupees';
export default function StoreSettingsPage() {
  const [s, setS] = useState<StoreSettings>(DEFAULT_STORE_SETTINGS); const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  useEffect(() => { api('/settings/store').then(setS); }, []);
  async function save() {
    try { setS(await api('/settings/store', { method: 'PUT', body: s })); setMsg({ t: 'Saved', ok: true }); } catch (e: any) { setMsg({ t: e.message, ok: false }); }
    setTimeout(() => setMsg(null), 6000);
  }
  const money = (label: string, key: keyof StoreSettings, help?: string) => <div><label className="label">{label}</label><Rupees value={s[key] as number} onChange={(v) => setS({ ...s, [key]: v })} />{help && <p className="mt-1 text-xs text-slate-500">{help}</p>}</div>;
  const num = (label: string, key: keyof StoreSettings) => <div><label className="label">{label}</label><input className="input" type="number" min={0} value={s[key] as number} onChange={(e) => setS({ ...s, [key]: Number(e.target.value) })} /></div>;
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold">Store settings</h1><div className="flex items-center gap-2">{msg && <span className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</span>}<button className="btn" onClick={save}>Save</button></div></div>
      <div className="card grid gap-4 sm:grid-cols-2">
        {num('Tax (%)', 'taxPercent')}
        {money('Shipping fee', 'shippingFlat')}
        {money('Free shipping on orders above', 'freeShippingAbove', '₹0 = never free')}
        {money('Smallest order accepted', 'minOrder')}
        {money('Largest cash-on-delivery order', 'maxCodOrder')}
        {num('Most of one item per order', 'maxQtyPerItem')}
        {num('Most different items in a cart', 'maxLines')}
        {num('Open orders per customer', 'maxOpenOrders')}
      </div>
      <div className="card space-y-2">
        <h2 className="font-medium">Payment methods</h2>
        {(Object.keys(PAYMENT_METHODS) as PaymentMethodKey[]).map((k) => (
          <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" disabled={!PAYMENT_METHODS[k].implemented} checked={!!s.paymentMethods[k] && PAYMENT_METHODS[k].implemented} onChange={(e) => setS({ ...s, paymentMethods: { ...s.paymentMethods, [k]: e.target.checked } })} /> {PAYMENT_METHODS[k].label}{!PAYMENT_METHODS[k].implemented && <span className="text-slate-500"> (not available yet)</span>}</label>
        ))}
      </div>
    </div>
  );
}
