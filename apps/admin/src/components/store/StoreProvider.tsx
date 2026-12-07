'use client';
import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { storeApi } from '@/lib/account-api';
export interface CartLine { key: string; productId: string; slug: string; name: string; image: string | null; qty: number; unit: number; choices: Record<string, string[]>; choiceText: string }
interface StoreCfg { symbol: string; taxPercent: number; shippingFlat: number; freeShippingAbove: number; minOrder: number; maxQtyPerItem: number; paymentMethods: { key: string; label: string }[] }
interface Ctx { config: StoreCfg | null; lines: CartLine[]; count: number; subtotal: number; add: (l: Omit<CartLine, 'key'>) => void; setQty: (key: string, qty: number) => void; clear: () => void }
const KEY = 'kk_store_cart';
const StoreCtx = createContext<Ctx | null>(null);
export const useStore = () => useContext(StoreCtx)!;
const lineKey = (id: string, c: Record<string, string[]>) => `${id}|${Object.keys(c).sort().map((g) => `${g}:${[...c[g]].sort().join(',')}`).join(';')}`;
/** The shopping cart. It lives in this browser until an order is placed; prices are re-checked by the server at checkout. */
export default function StoreProvider({ children }: { children: React.ReactNode }) {
  const [lines, setLines] = useState<CartLine[]>([]); const [config, setConfig] = useState<StoreCfg | null>(null);
  useEffect(() => {
    try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); if (Array.isArray(v)) setLines(v); } catch { /* corrupt cart: start empty */ }
    storeApi('/config').then(setConfig).catch(() => undefined);
  }, []);
  const save = (l: CartLine[]) => { setLines(l); localStorage.setItem(KEY, JSON.stringify(l)); };
  const max = config?.maxQtyPerItem ?? 10;
  const add = useCallback((l: Omit<CartLine, 'key'>) => {
    const key = lineKey(l.productId, l.choices);
    save(lines.some((x) => x.key === key) ? lines.map((x) => (x.key === key ? { ...x, qty: Math.min(x.qty + l.qty, max) } : x)) : [...lines, { ...l, key }]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [lines, max]);
  const value = useMemo<Ctx>(() => ({
    config, lines, add, count: lines.reduce((n, l) => n + l.qty, 0), subtotal: lines.reduce((n, l) => n + l.qty * l.unit, 0),
    setQty: (key, qty) => save(lines.map((l) => (l.key === key ? { ...l, qty: Math.min(qty, max) } : l)).filter((l) => l.qty > 0)), clear: () => save([]),
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [config, lines, add, max]);
  return <StoreCtx.Provider value={value}>{children}</StoreCtx.Provider>;
}
