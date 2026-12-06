'use client';
import Link from 'next/link';
import { useMemo, useState } from 'react';
import { MenuItemDto, OptionGroup, RestaurantDetail, formatMoney, priceLine } from '@cms/shared';
import Pic from '../Pic';
import { useShop } from './ShopProvider';

const VegMark = ({ veg }: { veg: boolean }) => (
  <span title={veg ? 'Vegetarian' : 'Non-vegetarian'} aria-label={veg ? 'Vegetarian' : 'Non-vegetarian'} style={{ display: 'inline-block', width: 14, height: 14, border: `2px solid ${veg ? '#15803d' : '#b91c1c'}`, borderRadius: 3, position: 'relative', flexShrink: 0 }}>
    <span style={{ position: 'absolute', inset: 2, borderRadius: '50%', background: veg ? '#15803d' : '#b91c1c' }} />
  </span>
);

/** Menu with section tabs, a veg filter, an options picker and a live cart bar. */
export default function MenuView({ r }: { r: RestaurantDetail }) {
  const { theme, cart, addLine, setQty, count, subtotal } = useShop();
  const [veg, setVeg] = useState(false);
  const [q, setQ] = useState('');
  const [picking, setPicking] = useState<MenuItemDto | null>(null);
  const canOrder = r.open && r.acceptingOrders;
  const here = cart.restaurant?.id === r.id;
  const inCart = (itemId: string) => (here ? cart.lines.filter((l) => l.itemId === itemId) : []);

  const menu = useMemo(() => r.menu
    .map((c) => ({ ...c, items: c.items.filter((i) => (!veg || i.isVeg) && (!q.trim() || (i.name + ' ' + (i.description ?? '')).toLowerCase().includes(q.trim().toLowerCase()))) }))
    .filter((c) => c.items.length), [r.menu, veg, q]);

  const restaurant = { id: r.id, slug: r.slug, name: r.name };
  const addPlain = (i: MenuItemDto) => addLine(restaurant, { itemId: i.id, name: i.name, isVeg: i.isVeg, qty: 1, unit: i.price, choices: {}, choiceText: '' });

  const chip = (on: boolean) => ({ padding: '6px 14px', borderRadius: 999, border: `1px solid ${on ? theme.primary : '#0003'}`, background: on ? theme.primary : theme.surface, color: on ? '#fff' : theme.text, fontSize: 14, cursor: 'pointer' }) as const;

  return (
    <div style={{ paddingBottom: count > 0 && here ? 80 : 0 }}>
      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 16, alignItems: 'center', marginBottom: 16 }}>
        {r.image && <Pic eager src={r.image} alt={r.name} style={{ width: 120, height: 120, objectFit: 'cover', borderRadius: theme.radius }} />}
        <div style={{ flex: 1, minWidth: 220 }}>
          <h1 style={{ fontSize: 28, fontWeight: 800, margin: 0 }}>{r.name}</h1>
          <div style={{ color: theme.mutedText }}>{r.cuisines.join(', ')}</div>
          <div style={{ color: theme.mutedText, fontSize: 14 }}>{r.address}</div>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, marginTop: 8, fontSize: 14 }}>
            {r.ratingCount > 0 && <b style={{ color: r.rating >= 4 ? '#15803d' : '#ca8a04' }}>★ {r.rating.toFixed(1)} <span style={{ color: theme.mutedText, fontWeight: 400 }}>({r.ratingCount})</span></b>}
            <span>{r.etaMinutes} mins</span><span>{formatMoney(r.costForTwo)} for two</span>
            {r.minOrder > 0 && <span>Min order {formatMoney(r.minOrder)}</span>}
          </div>
        </div>
      </div>

      {!canOrder && <div role="status" style={{ background: '#fef3c7', color: '#92400e', padding: '10px 14px', borderRadius: theme.radius, marginBottom: 12 }}>{r.open ? `${r.name} is not taking orders right now.` : `${r.name} is closed right now.`} You can still look at the menu.</div>}
      {r.distanceKm != null && r.deliverable === false && <div role="status" style={{ background: '#fee2e2', color: '#991b1b', padding: '10px 14px', borderRadius: theme.radius, marginBottom: 12 }}>This restaurant is {r.distanceKm} km from you and delivers up to {r.deliveryRadiusKm} km.</div>}

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 12 }}>
        <input value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search this menu" aria-label="Search this menu" style={{ padding: '8px 12px', borderRadius: 999, border: '1px solid #0003', background: theme.surface, color: theme.text, minWidth: 200 }} />
        <button style={chip(veg)} onClick={() => setVeg(!veg)}>Veg only</button>
        {menu.map((c) => <a key={c.id} href={`#cat-${c.id}`} style={{ ...chip(false), textDecoration: 'none' }}>{c.name}</a>)}
      </div>

      {menu.map((c) => (
        <section key={c.id} id={`cat-${c.id}`} style={{ marginBottom: 24, scrollMarginTop: 70 }}>
          <h2 style={{ fontSize: 20, fontWeight: 800, margin: '8px 0' }}>{c.name} <span style={{ color: theme.mutedText, fontWeight: 400, fontSize: 14 }}>({c.items.length})</span></h2>
          <div style={{ display: 'grid', gap: 12 }}>
            {c.items.map((i) => {
              const lines = inCart(i.id); const qty = lines.reduce((n, l) => n + l.qty, 0);
              const sold = !i.available;
              return (
                <div key={i.id} className="cms-card" style={{ display: 'flex', gap: 14, background: theme.surface, borderRadius: theme.radius, padding: 12, border: '1px solid #0001', opacity: sold ? 0.55 : 1 }}>
                  <div style={{ flex: 1, minWidth: 0 }}>
                    <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}><VegMark veg={i.isVeg} />{i.bestseller && <span style={{ color: '#b45309', fontSize: 12, fontWeight: 700 }}>★ Bestseller</span>}</div>
                    <div style={{ fontWeight: 700, marginTop: 2 }}>{i.name}</div>
                    <div style={{ fontWeight: 600 }}>{formatMoney(i.price)}{i.options.length > 0 && <span style={{ color: theme.mutedText, fontWeight: 400, fontSize: 13 }}> · customisable</span>}</div>
                    {i.description && <div style={{ color: theme.mutedText, fontSize: 13, marginTop: 4 }}>{i.description}</div>}
                  </div>
                  <div style={{ width: 120, flexShrink: 0, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
                    {i.image && <Pic src={i.image} alt={i.name} style={{ width: 120, height: 90, objectFit: 'cover', borderRadius: theme.radius }} />}
                    {sold ? <span style={{ color: theme.mutedText, fontSize: 13 }}>Sold out</span>
                      : !canOrder ? null
                      : qty > 0 && i.options.length === 0 ? (
                        <div style={{ display: 'flex', alignItems: 'center', border: `1px solid ${theme.primary}`, borderRadius: 8, overflow: 'hidden' }}>
                          <button aria-label={`Remove one ${i.name}`} onClick={() => setQty(lines[0].key, lines[0].qty - 1)} style={{ width: 34, height: 32, border: 0, background: 'none', color: theme.primary, fontSize: 18, cursor: 'pointer' }}>−</button>
                          <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 700 }}>{qty}</span>
                          <button aria-label={`Add one more ${i.name}`} onClick={() => setQty(lines[0].key, lines[0].qty + 1)} style={{ width: 34, height: 32, border: 0, background: 'none', color: theme.primary, fontSize: 18, cursor: 'pointer' }}>+</button>
                        </div>
                      ) : (
                        <button onClick={() => (i.options.length ? setPicking(i) : addPlain(i))} style={{ padding: '6px 24px', borderRadius: 8, border: `1px solid ${theme.primary}`, background: theme.surface, color: theme.primary, fontWeight: 800, cursor: 'pointer' }}>
                          ADD{qty > 0 ? ` (${qty})` : ''}
                        </button>
                      )}
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      ))}
      {menu.length === 0 && <p style={{ color: theme.mutedText }}>{r.menu.length ? 'No dishes match.' : 'This menu is empty for now.'}</p>}

      {count > 0 && here && (
        <Link href="/cart" style={{ position: 'fixed', left: 0, right: 0, bottom: 0, zIndex: 40, background: theme.primary, color: '#fff', padding: '14px 20px', display: 'flex', justifyContent: 'space-between', textDecoration: 'none', fontWeight: 700 }}>
          <span>{count} item{count === 1 ? '' : 's'} · {formatMoney(subtotal)}</span><span>View cart →</span>
        </Link>
      )}
      {picking && <OptionPicker item={picking} onClose={() => setPicking(null)} onAdd={(line) => { if (addLine(restaurant, line)) setPicking(null); }} />}
    </div>
  );
}

/** Chooses size and extras for one dish, showing the price as it changes. The server checks the same rules again. */
function OptionPicker({ item, onClose, onAdd }: { item: MenuItemDto; onClose: () => void; onAdd: (l: { itemId: string; name: string; isVeg: boolean; qty: number; unit: number; choices: Record<string, string[]>; choiceText: string }) => void }) {
  const { theme } = useShop();
  const first = (g: OptionGroup) => (g.required && !g.multi ? [g.choices[0].name] : []);
  const [picked, setPicked] = useState<Record<string, string[]>>(() => Object.fromEntries(item.options.map((g) => [g.name, first(g)])));
  const [qty, setQty] = useState(1);
  let unit = item.price, problem = '';
  try { unit = priceLine({ name: item.name, price: item.price, options: item.options }, picked).unit; } catch (e) { problem = (e as Error).message; }
  const toggle = (g: OptionGroup, name: string) => setPicked((p) => {
    const cur = p[g.name] ?? [];
    if (!g.multi) return { ...p, [g.name]: [name] };
    return { ...p, [g.name]: cur.includes(name) ? cur.filter((x) => x !== name) : g.max && cur.length >= g.max ? cur : [...cur, name] };
  });
  return (
    <div role="dialog" aria-modal="true" aria-label={item.name} onClick={onClose} style={{ position: 'fixed', inset: 0, background: '#0008', zIndex: 60, display: 'flex', alignItems: 'flex-end', justifyContent: 'center' }}>
      <div onClick={(e) => e.stopPropagation()} className="cms-modal" style={{ background: theme.surface, color: theme.text, width: '100%', maxWidth: 520, maxHeight: '85vh', overflowY: 'auto', borderRadius: `${theme.radius}px ${theme.radius}px 0 0`, padding: 20 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between' }}><h3 style={{ margin: 0, fontSize: 20 }}>{item.name}</h3><button onClick={onClose} aria-label="Close" style={{ background: 'none', border: 0, fontSize: 22, cursor: 'pointer', color: theme.text }}>✕</button></div>
        {item.options.map((g) => (
          <fieldset key={g.name} style={{ border: 0, padding: 0, margin: '16px 0 0' }}>
            <legend style={{ fontWeight: 700 }}>{g.name} <span style={{ fontWeight: 400, color: theme.mutedText, fontSize: 13 }}>{g.required ? 'Required' : 'Optional'}{g.multi ? (g.max ? ` · up to ${g.max}` : ' · pick any') : ' · pick one'}</span></legend>
            {g.choices.map((c) => (
              <label key={c.name} style={{ display: 'flex', alignItems: 'center', gap: 10, padding: '8px 0', cursor: 'pointer' }}>
                <input type={g.multi ? 'checkbox' : 'radio'} name={g.name} checked={(picked[g.name] ?? []).includes(c.name)} onChange={() => toggle(g, c.name)} />
                <span style={{ flex: 1 }}>{c.name}</span>{c.price > 0 && <span style={{ color: theme.mutedText }}>+{formatMoney(c.price)}</span>}
              </label>
            ))}
          </fieldset>
        ))}
        <div style={{ display: 'flex', alignItems: 'center', gap: 12, marginTop: 20 }}>
          <div style={{ display: 'flex', alignItems: 'center', border: '1px solid #0003', borderRadius: 8 }}>
            <button onClick={() => setQty(Math.max(1, qty - 1))} aria-label="Fewer" style={{ width: 36, height: 40, border: 0, background: 'none', fontSize: 18, cursor: 'pointer', color: theme.text }}>−</button>
            <span style={{ minWidth: 28, textAlign: 'center', fontWeight: 700 }}>{qty}</span>
            <button onClick={() => setQty(Math.min(20, qty + 1))} aria-label="More" style={{ width: 36, height: 40, border: 0, background: 'none', fontSize: 18, cursor: 'pointer', color: theme.text }}>+</button>
          </div>
          <button disabled={!!problem} onClick={() => onAdd({ itemId: item.id, name: item.name, isVeg: item.isVeg, qty, unit, choices: Object.fromEntries(Object.entries(picked).filter(([, v]) => v.length)), choiceText: Object.values(picked).flat().join(', ') })}
            style={{ flex: 1, height: 44, borderRadius: 8, border: 0, background: problem ? '#9ca3af' : theme.primary, color: '#fff', fontWeight: 800, cursor: problem ? 'not-allowed' : 'pointer' }}>
            {problem ? problem : `Add item · ${formatMoney(unit * qty)}`}
          </button>
        </div>
      </div>
    </div>
  );
}
