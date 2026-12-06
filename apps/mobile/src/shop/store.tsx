import React, { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { Alert } from 'react-native';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { Theme } from '@cms/shared';
import { customerToken, shopApi } from './api';
export interface CartLine { key: string; itemId: string; name: string; isVeg: boolean; qty: number; unit: number; choices: Record<string, string[]>; choiceText: string }
export interface Cart { restaurant: { id: string; slug: string; name: string } | null; lines: CartLine[] }
export interface Customer { id: string; phone: string; name: string | null; email: string | null }
export interface ShopConfig { symbol: string; tipOptions: number[]; paymentMethods: { key: string; label: string }[]; maxQtyPerItem: number; freeDeliveryAbove: number }
interface Ctx {
  theme: Theme; config: ShopConfig | null; cart: Cart; count: number; subtotal: number;
  addLine: (restaurant: Cart['restaurant'], line: Omit<CartLine, 'key'>) => Promise<boolean>;
  setQty: (key: string, qty: number) => void; clearCart: () => void;
  customer: Customer | null; ready: boolean;
  signIn: (token: string, customer: Customer) => Promise<void>; signOut: () => Promise<void>; refreshCustomer: () => Promise<void>;
}
const ShopCtx = createContext<Ctx | null>(null);
export const useShop = () => useContext(ShopCtx)!;
const CART_KEY = 'kk_cart';
const EMPTY: Cart = { restaurant: null, lines: [] };
const lineKey = (itemId: string, choices: Record<string, string[]>) => `${itemId}|${Object.keys(choices).sort().map((g) => `${g}:${[...choices[g]].sort().join(',')}`).join(';')}`;
const confirmAsync = (title: string, msg: string, yes: string) => new Promise<boolean>((res) =>
  Alert.alert(title, msg, [{ text: 'Keep current', style: 'cancel', onPress: () => res(false) }, { text: yes, onPress: () => res(true) }], { onDismiss: () => res(false) }));
/** Cart, customer session and shop settings. The cart lives on the phone until an order is placed. */
export function ShopProvider({ theme, children }: { theme: Theme; children: React.ReactNode }) {
  const [cart, setCart] = useState<Cart>(EMPTY);
  const [customer, setCustomer] = useState<Customer | null>(null);
  const [config, setConfig] = useState<ShopConfig | null>(null);
  const [ready, setReady] = useState(false);
  useEffect(() => {
    (async () => {
      try { const c = JSON.parse((await AsyncStorage.getItem(CART_KEY)) ?? 'null'); if (c?.lines) setCart(c); } catch { /* corrupt cart: start empty */ }
      shopApi('/config').then(setConfig).catch(() => undefined);
      customerToken.onSignedOut(() => setCustomer(null));
      if (await customerToken.load()) await shopApi('/me').then(setCustomer).catch(() => undefined);
      setReady(true);
    })();
  }, []);
  const save = (c: Cart) => { setCart(c); AsyncStorage.setItem(CART_KEY, JSON.stringify(c)).catch(() => undefined); };
  const addLine: Ctx['addLine'] = useCallback(async (restaurant, line) => {
    let base = cart;
    if (cart.restaurant && restaurant && cart.restaurant.id !== restaurant.id && cart.lines.length) {
      if (!(await confirmAsync('Start a new cart?', `Your cart has items from ${cart.restaurant.name}. Start a new cart with ${restaurant.name}?`, 'Start new'))) return false;
      base = EMPTY;
    }
    const key = lineKey(line.itemId, line.choices);
    const lines = base.lines.some((l) => l.key === key)
      ? base.lines.map((l) => (l.key === key ? { ...l, qty: Math.min(l.qty + line.qty, config?.maxQtyPerItem ?? 20) } : l))
      : [...base.lines, { ...line, key }];
    save({ restaurant, lines });
    return true;
  }, [cart, config]);
  const setQty = (key: string, qty: number) => {
    const lines = cart.lines.map((l) => (l.key === key ? { ...l, qty } : l)).filter((l) => l.qty > 0);
    save(lines.length ? { ...cart, lines } : EMPTY);
  };
  const value = useMemo<Ctx>(() => ({
    theme, config, cart, ready, customer, addLine, setQty, clearCart: () => save(EMPTY),
    count: cart.lines.reduce((n, l) => n + l.qty, 0), subtotal: cart.lines.reduce((n, l) => n + l.qty * l.unit, 0),
    signIn: async (t, c) => { await customerToken.set(t); setCustomer(c); },
    signOut: async () => { await customerToken.clear(); setCustomer(null); },
    refreshCustomer: async () => { setCustomer(await shopApi('/me')); },
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [theme, config, cart, customer, ready, addLine]);
  return <ShopCtx.Provider value={value}>{children}</ShopCtx.Provider>;
}
