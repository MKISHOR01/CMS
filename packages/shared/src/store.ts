import { OptionGroup, PAYMENT_METHODS, PaymentMethodKey, formatMoney } from './shop';
/**
 * Online store: products, cart, checkout, orders. Pure rules shared by the API (authoritative) and the website.
 * Money is integer paise. Payment methods come from the same registry as food ordering (cash on delivery only, for now).
 */
export interface StoreSettings {
  currency: 'INR'; symbol: string;
  taxPercent: number;
  /** paise, charged on every order below the free-shipping amount */ shippingFlat: number;
  /** orders at or above this ship free (paise, 0 = never) */ freeShippingAbove: number;
  /** smallest order accepted (paise) */ minOrder: number;
  /** largest cash-on-delivery order (paise) */ maxCodOrder: number;
  maxQtyPerItem: number; maxLines: number;
  /** orders a customer may have that are not delivered or cancelled yet */ maxOpenOrders: number;
  paymentMethods: Record<PaymentMethodKey, boolean>;
}
export const DEFAULT_STORE_SETTINGS: StoreSettings = {
  currency: 'INR', symbol: '₹', taxPercent: 5, shippingFlat: 4900, freeShippingAbove: 49900, minOrder: 0, maxCodOrder: 2_000_000,
  maxQtyPerItem: 10, maxLines: 30, maxOpenOrders: 5, paymentMethods: { cod: true, razorpay: false, stripe: false },
};
export const availableStorePayments = (s: StoreSettings): PaymentMethodKey[] =>
  (Object.keys(PAYMENT_METHODS) as PaymentMethodKey[]).filter((k) => PAYMENT_METHODS[k].implemented && s.paymentMethods[k]);

export function sanitizeStoreSettings(input: unknown): { value: StoreSettings; errors: string[] } {
  const d = DEFAULT_STORE_SETTINGS; const errors: string[] = [];
  const i = (input && typeof input === 'object' ? input : {}) as Record<string, any>;
  const int = (k: keyof StoreSettings, label: string, lo: number, hi: number) => {
    if (i[k] === undefined) return d[k] as number;
    const v = i[k];
    if (typeof v !== 'number' || !Number.isInteger(v) || v < lo || v > hi) { errors.push(`${label} must be a whole number from ${lo} to ${hi}`); return d[k] as number; }
    return v;
  };
  const methods = { ...d.paymentMethods };
  if (i.paymentMethods !== undefined) {
    if (typeof i.paymentMethods !== 'object' || i.paymentMethods === null) errors.push('Payment methods must be an object');
    else for (const k of Object.keys(PAYMENT_METHODS) as PaymentMethodKey[]) if (typeof i.paymentMethods[k] === 'boolean') methods[k] = i.paymentMethods[k];
  }
  return { errors, value: {
    currency: 'INR', symbol: d.symbol, taxPercent: int('taxPercent', 'Tax %', 0, 50), shippingFlat: int('shippingFlat', 'Shipping fee', 0, 10_000_000),
    freeShippingAbove: int('freeShippingAbove', 'Free shipping above', 0, 100_000_000), minOrder: int('minOrder', 'Minimum order', 0, 100_000_000),
    maxCodOrder: int('maxCodOrder', 'Cash on delivery limit', 0, 1_000_000_000), maxQtyPerItem: int('maxQtyPerItem', 'Most of one item', 1, 100),
    maxLines: int('maxLines', 'Most items in a cart', 1, 100), maxOpenOrders: int('maxOpenOrders', 'Open orders per customer', 1, 50), paymentMethods: methods,
  } };
}

/* ------------------------------ order status flow ------------------------------ */
export const STORE_ORDER_STATUSES = ['placed', 'confirmed', 'packed', 'shipped', 'delivered', 'cancelled', 'rejected'] as const;
export type StoreOrderStatus = (typeof STORE_ORDER_STATUSES)[number];
export const STORE_STATUS_LABEL: Record<StoreOrderStatus, string> = { placed: 'Order placed', confirmed: 'Confirmed', packed: 'Packed', shipped: 'Shipped', delivered: 'Delivered', cancelled: 'Cancelled', rejected: 'Rejected' };
export const STORE_TRANSITIONS: Record<StoreOrderStatus, StoreOrderStatus[]> = {
  placed: ['confirmed', 'rejected', 'cancelled'], confirmed: ['packed', 'cancelled'], packed: ['shipped', 'cancelled'], shipped: ['delivered'], delivered: [], cancelled: [], rejected: [],
};
export const canStoreTransition = (from: StoreOrderStatus, to: StoreOrderStatus) => STORE_TRANSITIONS[from]?.includes(to) ?? false;
/** Stock goes back on the shelf when an order ends this way. */
export const RELEASES_STOCK: StoreOrderStatus[] = ['cancelled', 'rejected'];
export const NEEDS_REASON_STORE: StoreOrderStatus[] = ['cancelled', 'rejected'];
export const isOpenStoreOrder = (s: StoreOrderStatus) => !['delivered', 'cancelled', 'rejected'].includes(s);
/** The customer may cancel by themselves only before the store confirms. */
export const CUSTOMER_CAN_CANCEL: StoreOrderStatus[] = ['placed'];

/* ----------------------------------- totals ----------------------------------- */
export interface StoreQuote { subtotal: number; shipping: number; tax: number; total: number; issues: string[] }
export function computeStoreQuote(lines: { unit: number; qty: number }[], s: StoreSettings): StoreQuote {
  const issues: string[] = [];
  const subtotal = lines.reduce((n, l) => n + l.unit * l.qty, 0);
  if (subtotal < s.minOrder) issues.push(`The minimum order is ${formatMoney(s.minOrder, s.symbol)}`);
  const shipping = s.freeShippingAbove > 0 && subtotal >= s.freeShippingAbove ? 0 : s.shippingFlat;
  const tax = Math.round((subtotal * s.taxPercent) / 100);
  return { subtotal, shipping, tax, total: subtotal + shipping + tax, issues };
}

/* ------------------------------- public shapes ------------------------------- */
export interface ProductCard { id: string; slug: string; name: string; image: string | null; price: number; comparePrice: number | null; inStock: boolean; hasOptions: boolean; category: { name: string; slug: string } | null }
export interface ProductDetail extends ProductCard { description: string | null; images: string[]; sku: string | null; options: OptionGroup[]; /** only when low (so shoppers see "Only 3 left") */ lowStock: number | null; maxQty: number }
export interface StoreOrderItem { productId: string; name: string; image: string | null; qty: number; unit: number; choices: { group: string; name: string; price: number }[] }
export interface StoreOrderDto {
  id: string; number: string; status: StoreOrderStatus; items: StoreOrderItem[]; subtotal: number; shipping: number; tax: number; total: number;
  paymentMethod: PaymentMethodKey; paymentStatus: 'pending' | 'paid' | 'failed' | 'refunded';
  address: { label: string; line1: string; line2: string | null; landmark: string | null; city: string; pincode: string; phone: string | null };
  note: string | null; cancelReason: string | null; carrier: string | null; trackingCode: string | null; placedAt: string;
  history: { status: StoreOrderStatus; at: string; by: string; reason?: string }[];
}
