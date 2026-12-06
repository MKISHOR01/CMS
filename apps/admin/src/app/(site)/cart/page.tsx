'use client';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import { AddressDto, formatMoney } from '@cms/shared';
import AddressForm from '@/components/shop/AddressForm';
import { useShop } from '@/components/shop/ShopProvider';
import { ShopError, shopApi } from '@/lib/shop-api';

interface QuoteResult { subtotal: number; deliveryFee: number; tax: number; tip: number; total: number; issues: string[]; etaMinutes: number }

export default function CartPage() {
  const { theme, config, cart, setQty, clearCart, customer, ready, subtotal } = useShop();
  const router = useRouter();
  const [addresses, setAddresses] = useState<AddressDto[]>([]);
  const [addressId, setAddressId] = useState('');
  const [adding, setAdding] = useState(false);
  const [tip, setTip] = useState(0);
  const [note, setNote] = useState('');
  const [method, setMethod] = useState('cod');
  const [quote, setQuote] = useState<QuoteResult | null>(null);
  const [err, setErr] = useState('');
  const [placing, setPlacing] = useState(false);

  const loadAddresses = useCallback(async () => {
    const list: AddressDto[] = await shopApi('/addresses');
    setAddresses(list); setAddressId((cur) => (list.some((a) => a.id === cur) ? cur : list.find((a) => a.isDefault)?.id ?? list[0]?.id ?? ''));
    setAdding(list.length === 0);
  }, []);
  useEffect(() => { if (customer) loadAddresses().catch(() => undefined); }, [customer, loadAddresses]);

  const linesBody = cart.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, choices: l.choices }));
  const sig = JSON.stringify([cart.restaurant?.id, linesBody, addressId, tip]);
  useEffect(() => {
    if (!customer || !cart.restaurant || !cart.lines.length) { setQuote(null); return; }
    let live = true;
    shopApi<QuoteResult>('/quote', { body: { restaurantId: cart.restaurant.id, lines: linesBody, addressId: addressId || undefined, tip } })
      .then((q) => { if (live) { setQuote(q); setErr(''); } })
      .catch((e: ShopError) => { if (live) { setQuote(null); setErr(e.message); } });
    return () => { live = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sig, customer]);

  async function placeOrder() {
    if (!cart.restaurant) return;
    setPlacing(true); setErr('');
    try {
      const o = await shopApi('/orders', { body: { restaurantId: cart.restaurant.id, lines: linesBody, addressId, paymentMethod: method, tip, note: note.trim() || undefined } });
      clearCart(); router.push(`/orders/${o.id}`);
    } catch (e: any) { setErr(e.message); setPlacing(false); }
  }

  const box = { background: theme.surface, borderRadius: theme.radius, border: '1px solid #0001', padding: 16 } as const;
  const primary = { width: '100%', padding: 14, borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 800, fontSize: 16, cursor: 'pointer' } as const;

  if (!cart.lines.length) return (
    <div style={{ textAlign: 'center', padding: '60px 0' }}>
      <div style={{ fontSize: 48 }}>🛒</div><h1 style={{ fontSize: 24, fontWeight: 800 }}>Your cart is empty</h1>
      <p style={{ color: theme.mutedText }}>Good food is always cooking. Go ahead and order some.</p>
      <Link href="/restaurants" style={{ display: 'inline-block', padding: '12px 24px', borderRadius: theme.radius, background: theme.primary, color: '#fff', fontWeight: 700, textDecoration: 'none' }}>See restaurants</Link>
    </div>
  );

  return (
    <div style={{ display: 'grid', gap: 16, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', alignItems: 'start' }}>
      <div style={{ display: 'grid', gap: 16 }}>
        <div style={box}>
          <h1 style={{ fontSize: 22, fontWeight: 800, margin: '0 0 4px' }}>Your cart</h1>
          <Link href={`/restaurant/${cart.restaurant!.slug}`} style={{ color: theme.primary, fontWeight: 600 }}>{cart.restaurant!.name}</Link>
          <div style={{ marginTop: 12, display: 'grid', gap: 12 }}>
            {cart.lines.map((l) => (
              <div key={l.key} style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
                <div style={{ flex: 1, minWidth: 0 }}><b>{l.name}</b>{l.choiceText && <div style={{ color: theme.mutedText, fontSize: 13 }}>{l.choiceText}</div>}</div>
                <div style={{ display: 'flex', alignItems: 'center', border: `1px solid ${theme.primary}`, borderRadius: 8 }}>
                  <button aria-label={`Remove one ${l.name}`} onClick={() => setQty(l.key, l.qty - 1)} style={{ width: 32, height: 30, border: 0, background: 'none', color: theme.primary, cursor: 'pointer', fontSize: 18 }}>−</button>
                  <span style={{ minWidth: 24, textAlign: 'center', fontWeight: 700 }}>{l.qty}</span>
                  <button aria-label={`Add one more ${l.name}`} disabled={l.qty >= (config?.maxQtyPerItem ?? 20)} onClick={() => setQty(l.key, l.qty + 1)} style={{ width: 32, height: 30, border: 0, background: 'none', color: theme.primary, cursor: 'pointer', fontSize: 18 }}>+</button>
                </div>
                <span style={{ width: 80, textAlign: 'right', fontWeight: 600 }}>{formatMoney(l.unit * l.qty)}</span>
              </div>
            ))}
          </div>
          <textarea value={note} onChange={(e) => setNote(e.target.value)} maxLength={300} placeholder="Any request for the restaurant? (e.g. less spicy)" rows={2} style={{ width: '100%', marginTop: 12, padding: 10, borderRadius: theme.radius, border: '1px solid #0003', background: theme.background, color: theme.text }} />
        </div>

        {customer && (
          <div style={box}>
            <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 8px' }}>Deliver to</h2>
            {addresses.map((a) => (
              <label key={a.id} style={{ display: 'flex', gap: 10, padding: '8px 0', cursor: 'pointer' }}>
                <input type="radio" name="addr" checked={addressId === a.id} onChange={() => { setAddressId(a.id); setAdding(false); }} />
                <span><b>{a.label}</b><br /><span style={{ color: theme.mutedText, fontSize: 14 }}>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city} {a.pincode}</span></span>
              </label>
            ))}
            {adding ? <AddressForm onSaved={async (a) => { await loadAddresses(); setAddressId(a.id); setAdding(false); }} onCancel={addresses.length ? () => setAdding(false) : undefined} />
              : <button onClick={() => setAdding(true)} style={{ background: 'none', border: 0, color: theme.primary, fontWeight: 700, cursor: 'pointer', padding: '8px 0' }}>+ Add a new address</button>}
          </div>
        )}
      </div>

      <div style={{ ...box, position: 'sticky', top: 12 }}>
        <h2 style={{ fontSize: 18, fontWeight: 800, margin: '0 0 12px' }}>Bill details</h2>
        {customer && config && (
          <div style={{ marginBottom: 12 }}>
            <div style={{ fontSize: 14, marginBottom: 6 }}>Tip your delivery partner</div>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {config.tipOptions.map((t) => <button key={t} onClick={() => setTip(t)} style={{ padding: '6px 14px', borderRadius: 999, border: `1px solid ${tip === t ? theme.primary : '#0003'}`, background: tip === t ? theme.primary : theme.surface, color: tip === t ? '#fff' : theme.text, cursor: 'pointer' }}>{t === 0 ? 'No tip' : formatMoney(t)}</button>)}
            </div>
          </div>
        )}
        <Row label="Item total" value={formatMoney(quote?.subtotal ?? subtotal)} />
        {quote ? (<>
          <Row label="Delivery fee" value={quote.deliveryFee === 0 ? 'FREE' : formatMoney(quote.deliveryFee)} />
          <Row label="Taxes" value={formatMoney(quote.tax)} />
          {quote.tip > 0 && <Row label="Tip" value={formatMoney(quote.tip)} />}
          <div style={{ borderTop: '1px solid #0002', margin: '10px 0', paddingTop: 10 }}><Row label="To pay" value={formatMoney(quote.total)} bold /></div>
          <p style={{ color: theme.mutedText, fontSize: 13, margin: '0 0 8px' }}>Arrives in about {quote.etaMinutes} minutes</p>
        </>) : <p style={{ color: theme.mutedText, fontSize: 13 }}>{customer ? (addressId ? 'Working out your total…' : 'Add an address to see delivery fee and total.') : 'Sign in to see the delivery fee and total.'}</p>}

        {customer && config && config.paymentMethods.length > 0 && (
          <div style={{ margin: '8px 0' }}>
            {config.paymentMethods.map((m) => <label key={m.key} style={{ display: 'flex', gap: 8, alignItems: 'center' }}><input type="radio" checked={method === m.key} onChange={() => setMethod(m.key)} /> {m.label}</label>)}
          </div>
        )}
        {quote?.issues.map((i) => <p key={i} role="alert" style={{ color: '#b91c1c', fontSize: 14, margin: '6px 0' }}>{i}</p>)}
        {err && <p role="alert" style={{ color: '#b91c1c', fontSize: 14, margin: '6px 0' }}>{err}</p>}

        {!ready ? null : !customer ? (
          <button style={primary} onClick={() => router.push('/login?next=/cart')}>Sign in to order</button>
        ) : (
          <button style={{ ...primary, opacity: placing || !addressId || !quote || quote.issues.length ? 0.5 : 1, cursor: placing || !quote || quote.issues.length ? 'not-allowed' : 'pointer' }}
            disabled={placing || !addressId || !quote || quote.issues.length > 0} onClick={placeOrder}>
            {placing ? 'Placing your order…' : quote ? `Place order · ${formatMoney(quote.total)}` : 'Place order'}
          </button>
        )}
        {customer && <p style={{ color: theme.mutedText, fontSize: 12, margin: '8px 0 0' }}>You pay the delivery partner in cash when your food arrives.</p>}
      </div>
    </div>
  );
}

function Row({ label, value, bold }: { label: string; value: string; bold?: boolean }) {
  return <div style={{ display: 'flex', justifyContent: 'space-between', padding: '3px 0', fontWeight: bold ? 800 : 400, fontSize: bold ? 17 : 15 }}><span>{label}</span><span>{value}</span></div>;
}
