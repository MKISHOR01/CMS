'use client';
import { useEffect, useState } from 'react';
import { CommerceSettings, DEFAULT_COMMERCE, PAYMENT_METHODS, PaymentMethodKey, formatMoney } from '@cms/shared';
import { api } from '@/lib/api';
import Rupees from '@/components/Rupees';

export default function ShopSettings() {
  const [s, setS] = useState<CommerceSettings>(DEFAULT_COMMERCE);
  const [saved, setSaved] = useState<CommerceSettings>(DEFAULT_COMMERCE);
  const [msg, setMsg] = useState<{ t: string; ok: boolean } | null>(null);
  useEffect(() => { api('/settings/commerce').then((r) => { setS(r); setSaved(r); }); }, []);
  const dirty = JSON.stringify(s) !== JSON.stringify(saved);
  async function save() {
    try { const r = await api('/settings/commerce', { method: 'PUT', body: s }); setS(r); setSaved(r); setMsg({ t: 'Saved. New prices apply to the next quote.', ok: true }); } catch (e: any) { setMsg({ t: e.message, ok: false }); }
    setTimeout(() => setMsg(null), 6000);
  }
  const num = (label: string, key: keyof CommerceSettings, help?: string, step = 1) => (
    <div><label className="label">{label}</label><input className="input" type="number" step={step} min={0} value={s[key] as number} onChange={(e) => setS({ ...s, [key]: Number(e.target.value) })} />{help && <p className="mt-1 text-xs text-slate-400">{help}</p>}</div>
  );
  const money = (label: string, key: keyof CommerceSettings, help?: string) => (
    <div><label className="label">{label}</label><Rupees value={s[key] as number} onChange={(v) => setS({ ...s, [key]: v })} />{help && <p className="mt-1 text-xs text-slate-400">{help}</p>}</div>
  );
  return (
    <div className="max-w-3xl space-y-4">
      <div className="flex items-center justify-between"><h1 className="text-2xl font-semibold">Shop settings</h1>
        <div className="flex items-center gap-2">{msg && <span className={`text-sm ${msg.ok ? 'text-green-600' : 'text-red-600'}`}>{msg.t}</span>}<button className="btn" disabled={!dirty} onClick={save}>Save</button></div></div>

      <div className="card space-y-4">
        <h2 className="font-medium">Delivery and tax</h2>
        <div className="grid gap-4 sm:grid-cols-2">
          {num('Tax (GST) on food, %', 'taxPercent', 'Added to the food total.', 0.5)}
          {money('Delivery fee', 'deliveryBaseFee', 'Charged on every order that is not free.')}
          {num('Free delivery distance, km', 'freeKm', 'No extra distance charge within this.', 0.5)}
          {money('Extra fee per km after that', 'deliveryPerKm', 'Each started km counts.')}
          {money('Free delivery for orders from', 'freeDeliveryAbove', '₹0 turns free delivery off.')}
          {money('Largest cash on delivery order', 'maxCodOrder', 'Protects against fake big cash orders.')}
          {num('Most of one dish per order', 'maxQtyPerItem')}
          {num('Most different items per order', 'maxLines')}
        </div>
        <p className="text-xs text-slate-500">Example: a ₹{'400'} order {formatMoney(s.deliveryBaseFee)} delivery + {s.taxPercent}% tax = {formatMoney(40000 + s.deliveryBaseFee + Math.round(40000 * s.taxPercent / 100))} (before any distance charge).</p>
      </div>

      <div className="card space-y-3">
        <h2 className="font-medium">Tip choices</h2>
        <div className="flex flex-wrap gap-2">
          {s.tipOptions.map((t, i) => (
            <div key={i} className="flex items-center gap-1"><div className="w-28"><Rupees value={t} onChange={(v) => setS({ ...s, tipOptions: s.tipOptions.map((x, k) => (k === i ? v : x)) })} /></div><button className="btn-ghost !px-2" onClick={() => setS({ ...s, tipOptions: s.tipOptions.filter((_, k) => k !== i) })}>✕</button></div>
          ))}
          {s.tipOptions.length < 8 && <button className="btn-ghost" onClick={() => setS({ ...s, tipOptions: [...s.tipOptions, 1000] })}>+ Add</button>}
        </div>
      </div>

      <div className="card space-y-3">
        <h2 className="font-medium">Payment methods</h2>
        <p className="text-sm text-slate-500">Only cash on delivery works for now. Online gateways will appear here as soon as they are connected, and then switching them on is a single tick.</p>
        {(Object.keys(PAYMENT_METHODS) as PaymentMethodKey[]).map((k) => {
          const m = PAYMENT_METHODS[k];
          return (
            <label key={k} className={`flex items-center gap-3 rounded-lg border border-slate-200 p-3 dark:border-slate-700 ${m.implemented ? '' : 'opacity-60'}`}>
              <input type="checkbox" disabled={!m.implemented || k === 'cod'} checked={m.implemented && s.paymentMethods[k]} onChange={(e) => setS({ ...s, paymentMethods: { ...s.paymentMethods, [k]: e.target.checked } })} />
              <span className="flex-1"><b>{m.label}</b></span>
              <span className={`rounded px-2 py-0.5 text-xs ${m.implemented ? 'bg-green-100 text-green-800' : 'bg-slate-200 text-slate-700'}`}>{m.implemented ? 'Works now' : 'Coming later'}</span>
            </label>
          );
        })}
      </div>

      <div className="card space-y-2">
        <h2 className="font-medium">Time zone</h2>
        <input className="input !w-64" value={s.timezone} onChange={(e) => setS({ ...s, timezone: e.target.value })} />
        <p className="text-xs text-slate-500">Used for opening hours, e.g. Asia/Kolkata.</p>
      </div>
    </div>
  );
}
