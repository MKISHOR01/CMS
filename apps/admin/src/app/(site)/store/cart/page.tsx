'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AddressDto, formatMoney } from '@cms/shared';
import AddressForm from '@/components/account/AddressForm';
import { useAccount } from '@/components/account/AccountProvider';
import { useStore } from '@/components/store/StoreProvider';
import Pic from '@/components/Pic';
import { accountApi, storeApi } from '@/lib/account-api';

interface Quote { subtotal: number; shipping: number; tax: number; total: number; issues: string[] }

export default function StoreCart() {
  const { theme, customer, ready } = useAccount();
  const { lines, setQty, clear, config } = useStore();
  const router = useRouter();
  const [addresses, setAddresses] = useState<AddressDto[]>([]); const [addressId, setAddressId] = useState(''); const [adding, setAdding] = useState(false);
  const [note, setNote] = useState(''); const [quote, setQuote] = useState<Quote | null>(null); const [err, setErr] = useState(''); const [placing, setPlacing] = useState(false);
  const loadAddresses = useCallback(async () => {
    const list = await accountApi<AddressDto[]>('/addresses');
    setAddresses(list); setAddressId((cur) => (list.some((a) => a.id === cur) ? cur : list.find((a) => a.isDefault)?.id ?? list[0]?.id ?? '')); setAdding(list.length === 0);
  }, []);
  useEffect(() => { if (customer) loadAddresses().catch(() => undefined); }, [customer, loadAddresses]);
  const body = lines.map((l) => ({ productId: l.productId, qty: l.qty, choices: l.choices }));
  const sig = JSON.stringify(body);
  useEffect(() => {
    if (!customer || !lines.length) { setQuote(null); return; }
    let live = true;
    storeApi<Quote>('/quote', { body: { lines: body } }).then((q) => { if (live) { setQuote(q); setErr(''); } }).catch((e) => { if (live) { setQuote(null); setErr(e.message); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, customer]);
  async function place() {
    setPlacing(true); setErr('');
    try {
      const o = await storeApi('/orders', { body: { lines: body, addressId, paymentMethod: 'cod', note: note.trim() || undefined } });
      clear(); router.push(`/store/orders/${o.id}`);
    } catch (e: any) { setErr(e.message); setPlacing(false); }
  }
  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16 } as const;
  const row = (l: string, v: string, bold?: boolean) => <div key={l} style={{ display: 'flex', justifyContent: 'space-between', fontWeight: bold ? 800 : 400, color: bold ? theme.text : theme.mutedText }}><span>{l}</span><span style={{ color: theme.text }}>{v}</span></div>;
  if (!lines.length) return (
    <div style={{ textAlign: 'center', padding: '60px 0' }}>
      <div style={{ fontSize: 48 }}>🛒</div><h1 style={{ fontSize: 24, fontWeight: 800 }}>Your cart is empty</h1>
      <Link href="/store" style={{ display: 'inline-block', padding: '12px 24px', borderRadius: theme.radius, background: theme.primary, color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Continue shopping</Link>
    </div>
  );
  return (
    <div style={{ maxWidth: 720, margin: '0 auto', display: 'grid', gap: 16 }}>
      <h1 style={{ fontSize: 26, fontWeight: 800, margin: 0 }}>Your cart</h1>
      <div style={box}>
        {lines.map((l) => (
          <div key={l.key} style={{ display: 'flex', gap: 12, alignItems: 'center', padding: '8px 0', borderBottom: '1px solid #0001' }}>
            <div style={{ width: 56, height: 56, borderRadius: 8, overflow: 'hidden', background: '#e2e8f0', flex: 'none' }}>{l.image && <Pic src={l.image} alt="" sizes="56px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</div>
            <div style={{ flex: 1, minWidth: 0 }}><Link href={`/store/${encodeURIComponent(l.slug)}`} style={{ color: theme.text, fontWeight: 600 }}>{l.name}</Link>{l.choiceText && <div style={{ color: theme.mutedText, fontSize: 13 }}>{l.choiceText}</div>}</div>
            <button aria-label={`Fewer ${l.name}`} onClick={() => setQty(l.key, l.qty - 1)} style={{ padding: '4px 10px', border: '1px solid #0003', borderRadius: 6, background: 'none', color: theme.text, cursor: 'pointer' }}>−</button>
            <span style={{ minWidth: 20, textAlign: 'center' }}>{l.qty}</span>
            <button aria-label={`More ${l.name}`} onClick={() => setQty(l.key, l.qty + 1)} style={{ padding: '4px 10px', border: '1px solid #0003', borderRadius: 6, background: 'none', color: theme.text, cursor: 'pointer' }}>+</button>
            <span style={{ minWidth: 76, textAlign: 'right' }}>{formatMoney(l.unit * l.qty)}</span>
          </div>
        ))}
        <button onClick={() => { if (confirm('Remove everything from your cart?')) clear(); }} style={{ marginTop: 8, background: 'none', border: 0, color: '#b91c1c', cursor: 'pointer' }}>Clear cart</button>
      </div>
      {ready && !customer ? (
        <div style={{ ...box, textAlign: 'center' }}>
          <p style={{ margin: '0 0 12px' }}>Sign in to see shipping and place your order. Your cart will be waiting.</p>
          <Link href="/login?next=/store/cart" style={{ display: 'inline-block', padding: '12px 24px', borderRadius: theme.radius, background: theme.primary, color: '#fff', fontWeight: 700, textDecoration: 'none' }}>Sign in</Link>
        </div>
      ) : (
        <>
          <div style={box}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}>Ship to</h2>
            {addresses.map((a) => (
              <label key={a.id} style={{ display: 'flex', gap: 10, padding: '8px 0', cursor: 'pointer' }}>
                <input type="radio" name="addr" checked={a.id === addressId} onChange={() => setAddressId(a.id)} />
                <span><b>{a.label}</b><span style={{ display: 'block', color: theme.mutedText, fontSize: 14 }}>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city} {a.pincode}</span></span>
              </label>
            ))}
            {adding ? <AddressForm onSaved={async (a) => { await loadAddresses(); setAddressId(a.id); setAdding(false); }} onCancel={addresses.length ? () => setAdding(false) : undefined} />
              : <button onClick={() => setAdding(true)} style={{ background: 'none', border: 0, color: theme.primary, fontWeight: 700, cursor: 'pointer', padding: '8px 0 0' }}>+ Add a new address</button>}
          </div>
          <div style={box}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}>Payment</h2>
            {(config?.paymentMethods ?? [{ key: 'cod', label: 'Cash on delivery' }]).map((m) => <label key={m.key} style={{ display: 'flex', gap: 8 }}><input type="radio" checked readOnly /> {m.label}</label>)}
            <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} rows={2} placeholder="Note for the seller (optional)" aria-label="Note" style={{ marginTop: 12, width: '100%', padding: '10px 12px', borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text }} />
          </div>
          {quote && (
            <div style={{ ...box, display: 'grid', gap: 6 }}>
              {row('Items', formatMoney(quote.subtotal))}{row('Shipping', quote.shipping ? formatMoney(quote.shipping) : 'FREE')}{row('Tax', formatMoney(quote.tax))}{row('To pay', formatMoney(quote.total), true)}
              {quote.issues.map((i) => <div key={i} role="alert" style={{ color: '#b91c1c' }}>{i}</div>)}
            </div>
          )}
          {err && <p role="alert" style={{ color: '#b91c1c', margin: 0 }}>{err}</p>}
          <button disabled={!quote || quote.issues.length > 0 || !addressId || placing} onClick={place} style={{ padding: 14, borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer', opacity: !quote || quote.issues.length || !addressId || placing ? 0.5 : 1 }}>{placing ? 'Placing…' : quote ? `Place order · ${formatMoney(quote.total)}` : 'Place order'}</button>
        </>
      )}
    </div>
  );
}
