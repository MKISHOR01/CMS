'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Theme } from '@cms/shared';
import { customerToken, shopApi } from '@/lib/shop-api';

export interface CartLine { key: string; itemId: string; name: string; isVeg: boolean; qty: number; unit: number; choices: Record<string, string[]>; choiceText: string }
export interface Cart { restaurant: { id: string; slug: string; name: string } | null; lines: CartLine[] }
export interface Customer { id: string; phone: string; name: string | null; email: string | null }
export interface Place { lat: number; lng: number; label?: string }
interface ShopConfig { symbol: string; tipOptions: number[]; paymentMethods: { key: string; label: string }[]; maxQtyPerItem: number; freeDeliveryAbove: number }

interface Ctx {
  theme: Theme; config: ShopConfig | null;
  cart: Cart; count: number; subtotal: number;
  /** returns false when the cart belongs to another restaurant and the customer chose not to replace it */
  addLine: (restaurant: Cart['restaurant'], line: Omit<CartLine, 'key'>) => boolean;
  setQty: (key: string, qty: number) => void; clearCart: () => void;
  customer: Customer | null; ready: boolean;
  signIn: (token: string, customer: Customer) => void; signOut: () => void; refreshCustomer: () => Promise<void>;
  place: Place | null; setPlace: (p: Place | null) => void;
}
const ShopCtx = createContext<Ctx | null>(null);
export const useShop = () => useContext(ShopCtx)!;
const CART_KEY = 'kk_cart', PLACE_KEY = 'kk_place';
const EMPTY: Cart = { restaurant: null, lines: [] };
const lineKey = (itemId: string, choices: Record<string, string[]>) => `${itemId}|${Object.keys(choices).sort().map((g) => `${g}:${[...choices[g]].sort().join(',')}`).join(';')}`;

/** Cart, customer session and location for the shop pages. The cart lives in the browser until an order is placed. */
export default function ShopProvider({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  const [cart, setCart] = useState<Cart>(EMPTY);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [config, setConfig] = useState<ShopConfig | null>(null);
  const [place, setPlaceState] = useState<Place | null>(null);
  const [ready, setReady] = useState(false);

  useEffect(() => {
    try { const c = JSON.parse(localStorage.getItem(CART_KEY) ?? 'null'); if (c?.lines) setCart(c); } catch { /* corrupt cart: start empty */ }
    try { const p = JSON.parse(localStorage.getItem(PLACE_KEY) ?? 'null'); if (p?.lat) setPlaceState(p); } catch { /* ignore */ }
    shopApi('/config').then(setConfig).catch(() => undefined);
    const onOut = () => setCustomer(null);
    window.addEventListener('kk-signed-out', onOut);
    if (customerToken.get()) shopApi('/me').then(setCustomer).catch(() => undefined).finally(() => setReady(true)); else setReady(true);
    return () => window.removeEventListener('kk-signed-out', onOut);
  }, []);

  const save = (c: Cart) => { setCart(c); localStorage.setItem(CART_KEY, JSON.stringify(c)); };
  const addLine: Ctx['addLine'] = useCallback((restaurant, line) => {
    let base = cart;
    if (cart.restaurant && restaurant && cart.restaurant.id !== restaurant.id && cart.lines.length) {
      if (!confirm(`Your cart has items from ${cart.restaurant.name}. Start a new cart with ${restaurant.name}?`)) return false;
      base = EMPTY;
    }
    const key = lineKey(line.itemId, line.choices);
    const lines = base.lines.some((l) => l.key === key)
      ? base.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(l.qty + line.qty, config?.maxQtyPerItem ?? 20) } : l))
      : [...base.lines, { ...line, key }];
    save({ restaurant, lines });
    return true;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cart, config]);
  const setQty = (key: string, qty: number) => {
    const lines = cart.lines.map((l) => (l.key === key ? { ...l, qty } : l)).filter((l) => l.qty > 0);
    save(lines.length ? { ...cart, lines } : EMPTY);
  };
  const clearCart = () => save(EMPTY);
  const count = cart.lines.reduce((n, l) => n + l.qty, 0);
  const subtotal = cart.lines.reduce((n, l) => n + l.qty * l.unit, 0);

  const value = useMemo<Ctx>(() => ({
    theme, config, cart, count, subtotal, addLine, setQty, clearCart, customer, ready,
    signIn: (t, c) => { customerToken.set(t); setCustomer(c); },
    signOut: () => { customerToken.clear(); setCustomer(null); },
    refreshCustomer: async () => { setCustomer(await shopApi('/me')); },
    place, setPlace: (p) => { setPlaceState(p); if (p) localStorage.setItem(PLACE_KEY, JSON.stringify(p)); else localStorage.removeItem(PLACE_KEY); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [theme, config, cart, customer, ready, place, addLine]);
  return <ShopCtx.Provider value={value}>{children}</ShopCtx.Provider>;
}
