'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { ProductDetail, formatMoney, priceLine } from '@cms/shared';
import { useAccount } from '../account/AccountProvider';
import Pic from '../Pic';
import { useStore } from './StoreProvider';
/** Product page: pictures, choices (size, colour...), quantity, add to cart. */
export default function ProductView({ p }: { p: ProductDetail }) {
  const { theme } = useAccount(); const { add } = useStore();
  const gallery = [p.image, ...p.images].filter(Boolean) as string[];
  const [shown, setShown] = useState(0); const [qty, setQty] = useState(1); const [added, setAdded] = useState(false);
  const [picked, setPicked] = useState<Record<string, string[]>>(() => { const i: Record<string, string[]> = {}; for (const g of p.options) if (g.required && !g.multi && g.choices[0]) i[g.name] = [g.choices[0].name]; return i; });
  const { unit, problem } = useMemo(() => { try { return { unit: priceLine({ name: p.name, price: p.price, options: p.options }, picked).unit, problem: '' }; } catch (e) { return { unit: p.price, problem: (e as Error).message }; } }, [p, picked]);
  const toggle = (g: ProductDetail['options'][number], name: string) => setPicked((s) => {
    const cur = s[g.name] ?? [];
    if (!g.multi) return { ...s, [g.name]: [name] };
    if (cur.includes(name)) return { ...s, [g.name]: cur.filter((n) => n !== name) };
    if (g.max && cur.length >= g.max) return s;
    return { ...s, [g.name]: [...cur, name] };
  });
  function addToCart() {
    add({ productId: p.id, slug: p.slug, name: p.name, image: p.image, qty, unit, choices: picked, choiceText: Object.values(picked).flat().join(', ') });
    setAdded(true); setTimeout(() => setAdded(false), 3000);
  }
  return (
    <div style={{ display: 'grid', gap: 24, gridTemplateColumns: 'repeat(auto-fit, minmax(300px, 1fr))', maxWidth: 1000, margin: '0 auto' }}>
      <div>
        <div style={{ background: '#e2e8f0', borderRadius: theme.radius, overflow: 'hidden', aspectRatio: '1 / 1' }}>{gallery[shown] && <Pic src={gallery[shown]} alt={p.name} sizes="(max-width: 800px) 100vw, 500px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} />}</div>
        {gallery.length > 1 && <div style={{ display: 'flex', gap: 8, marginTop: 8 }}>{gallery.map((g, i) => <button key={g + i} aria-label={`Picture ${i + 1}`} onClick={() => setShown(i)} style={{ width: 56, height: 56, padding: 0, border: `2px solid ${i === shown ? theme.primary : 'transparent'}`, borderRadius: 8, overflow: 'hidden', cursor: 'pointer', background: '#e2e8f0' }}><Pic src={g} alt="" sizes="56px" style={{ width: '100%', height: '100%', objectFit: 'cover' }} /></button>)}</div>}
      </div>
      <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
        <Link href="/store" style={{ color: theme.primary, fontSize: 14 }}>← Store</Link>
        <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0 }}>{p.name}</h1>
        <div><b style={{ fontSize: 24 }}>{formatMoney(unit)}</b>{p.comparePrice && <span style={{ marginLeft: 10, color: theme.mutedText, textDecoration: 'line-through' }}>{formatMoney(p.comparePrice)}</span>}</div>
        {p.lowStock !== null && <div style={{ color: '#b45309', fontWeight: 700 }}>Only {p.lowStock} left</div>}
        {p.options.map((g) => (
          <fieldset key={g.name} style={{ border: 0, padding: 0, margin: 0 }}>
            <legend style={{ fontWeight: 700, marginBottom: 6 }}>{g.name}{g.required ? '' : ' (optional)'}</legend>
            <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap' }}>
              {g.choices.map((c) => { const on = (picked[g.name] ?? []).includes(c.name); return <button key={c.name} aria-pressed={on} onClick={() => toggle(g, c.name)} style={{ padding: '8px 14px', borderRadius: theme.radius, border: `1px solid ${theme.primary}`, background: on ? theme.primary : 'transparent', color: on ? '#fff' : theme.primary, cursor: 'pointer' }}>{c.name}{c.price ? ` +${formatMoney(c.price)}` : ''}</button>; })}
            </div>
          </fieldset>
        ))}
        {p.description && <p style={{ whiteSpace: 'pre-wrap', margin: 0 }}>{p.description}</p>}
        {p.sku && <div style={{ color: theme.mutedText, fontSize: 13 }}>Code: {p.sku}</div>}
        {p.inStock ? (
          <div style={{ display: 'flex', gap: 12, alignItems: 'center' }}>
            <div style={{ display: 'flex', alignItems: 'center', border: '1px solid #0003', borderRadius: theme.radius }}>
              <button aria-label="Fewer" onClick={() => setQty(Math.max(1, qty - 1))} style={{ padding: '8px 14px', background: 'none', border: 0, cursor: 'pointer', color: theme.text }}>−</button>
              <span aria-live="polite" style={{ minWidth: 28, textAlign: 'center' }}>{qty}</span>
              <button aria-label="More" onClick={() => setQty(Math.min(p.maxQty, qty + 1))} style={{ padding: '8px 14px', background: 'none', border: 0, cursor: 'pointer', color: theme.text }}>+</button>
            </div>
            <button disabled={!!problem} onClick={addToCart} style={{ flex: 1, padding: 12, borderRadius: theme.radius, border: 0, background: theme.primary, color: '#fff', fontWeight: 700, fontSize: 16, cursor: 'pointer', opacity: problem ? 0.5 : 1 }}>Add to cart</button>
          </div>
        ) : <div style={{ color: '#b91c1c', fontWeight: 700 }}>Sold out</div>}
        {problem && <div role="alert" style={{ color: '#b91c1c', fontSize: 14 }}>{problem}</div>}
        {added && <div role="status" style={{ color: '#15803d' }}>Added. <Link href="/store/cart" style={{ color: theme.primary, fontWeight: 700 }}>View cart</Link></div>}
      </div>
    </div>
  );
}
