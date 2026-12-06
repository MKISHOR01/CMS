import {
  ALWAYS_OPEN, DEFAULT_COMMERCE, availablePaymentMethods, canTransition, computeQuote, distanceKm, formatMoney, isOpenNow, normalizePhone,
  ORDER_STATUSES, ORDER_TRANSITIONS, priceLine, rupees, sanitizeCommerce, sanitizeHours, OptionGroup,
} from '@cms/shared';

describe('money', () => {
  it.each([
    [0, '₹0'], [100, '₹1'], [12345, '₹123.45'], [3000, '₹30'], [99900, '₹999'], [100000, '₹1,000'], [12345678, '₹1,23,456.78'],
    [1000000000, '₹1,00,00,000'], [5, '₹0.05'], [-2550, '-₹25.50'],
  ])('formats %d paise as %s (Indian grouping)', (paise, text) => { expect(formatMoney(paise)).toBe(text); });
  it('converts rupees to whole paise without float drift', () => { expect(rupees(19.99)).toBe(1999); expect(rupees(0.1 + 0.2)).toBe(30); });
});

describe('price of one dish with options', () => {
  const groups: OptionGroup[] = [
    { name: 'Size', required: true, choices: [{ name: 'Regular', price: 0 }, { name: 'Large', price: 5000 }] },
    { name: 'Extras', multi: true, max: 2, choices: [{ name: 'Cheese', price: 2000 }, { name: 'Egg', price: 1500 }, { name: 'Raita', price: 1000 }] },
  ];
  const dish = { name: 'Biryani', price: 25000, options: groups };
  it('adds the chosen extras to the base price', () => {
    expect(priceLine(dish, { Size: ['Large'], Extras: ['Cheese', 'Egg'] })).toMatchObject({ unit: 25000 + 5000 + 2000 + 1500 });
    expect(priceLine(dish, { Size: ['Regular'] }).unit).toBe(25000);
  });
  it.each([
    [{}, /Choose Size/], [{ Size: ['Regular', 'Large'] }, /only one Size/], [{ Size: ['Huge'] }, /not available/],
    [{ Size: ['Regular'], Extras: ['Cheese', 'Egg', 'Raita'] }, /at most 2/], [{ Size: ['Regular'], Extras: ['Cheese', 'Cheese'] }, /repeated/],
    [{ Size: ['Regular'], Bogus: ['x'] }, /no option "Bogus"/],
  ])('rejects %j', (picked, message) => { expect(() => priceLine(dish, picked as any)).toThrow(message); });
});

describe('order total', () => {
  const restaurant = { minOrder: 10000, deliveryRadiusKm: 8 };
  const base = { lines: [{ unit: 20000, qty: 2 }], distanceKm: 1, restaurant, commerce: DEFAULT_COMMERCE };
  it('adds delivery fee and tax to the subtotal', () => {
    expect(computeQuote(base)).toEqual({ subtotal: 40000, deliveryFee: 3000, tax: 2000, tip: 0, total: 45000, issues: [] });
  });
  it('charges per started km beyond the free distance, and only the base fee when the distance is unknown', () => {
    expect(computeQuote({ ...base, distanceKm: 2 }).deliveryFee).toBe(3000);       // within the free 2 km
    expect(computeQuote({ ...base, distanceKm: 2.1 }).deliveryFee).toBe(3000 + 800); // 0.1 km over rounds up to 1 km
    expect(computeQuote({ ...base, distanceKm: 6.5 }).deliveryFee).toBe(3000 + 5 * 800);
    expect(computeQuote({ ...base, distanceKm: null }).deliveryFee).toBe(3000);
  });
  it('makes delivery free from the configured amount', () => {
    expect(computeQuote({ ...base, lines: [{ unit: 24950, qty: 2 }] }).deliveryFee).toBe(0);   // 499 and above
    expect(computeQuote({ ...base, lines: [{ unit: 24949, qty: 2 }] }).deliveryFee).toBe(3000);
    expect(computeQuote({ ...base, commerce: { ...DEFAULT_COMMERCE, freeDeliveryAbove: 0 }, lines: [{ unit: 99999, qty: 1 }] }).deliveryFee).toBe(3000);
  });
  it('rounds tax to the nearest paisa and adds the tip', () => {
    expect(computeQuote({ ...base, lines: [{ unit: 9999, qty: 1 }], restaurant: { ...restaurant, minOrder: 0 } }).tax).toBe(500); // 499.95 -> 500
    expect(computeQuote({ ...base, tip: 3000 }).total).toBe(48000);
    expect(computeQuote({ ...base, tip: -500 }).tip).toBe(0);
  });
  it('reports a too-small order and an address that is too far, without refusing to calculate', () => {
    expect(computeQuote({ ...base, lines: [{ unit: 5000, qty: 1 }] }).issues[0]).toMatch(/minimum order here is ₹100/);
    expect(computeQuote({ ...base, distanceKm: 12 }).issues[0]).toMatch(/delivers up to 8 km/);
  });
  it('never returns fractional paise', () => {
    for (const unit of [1, 33, 999, 12345]) for (const pct of [5, 12, 18]) {
      const q = computeQuote({ ...base, lines: [{ unit, qty: 3 }], commerce: { ...DEFAULT_COMMERCE, taxPercent: pct }, restaurant: { ...restaurant, minOrder: 0 } });
      for (const v of [q.subtotal, q.deliveryFee, q.tax, q.total]) expect(Number.isInteger(v)).toBe(true);
    }
  });
});

describe('order status flow', () => {
  it('only allows the intended steps and has no way out of a finished order', () => {
    expect(canTransition('placed', 'accepted')).toBe(true);
    expect(canTransition('placed', 'delivered')).toBe(false);
    expect(canTransition('preparing', 'accepted')).toBe(false);
    for (const done of ['delivered', 'cancelled', 'rejected'] as const) for (const to of ORDER_STATUSES) expect(canTransition(done, to)).toBe(false);
  });
  it('every status is reachable from placed', () => {
    const seen = new Set<string>(['placed']); const todo = ['placed'];
    while (todo.length) for (const n of ORDER_TRANSITIONS[todo.pop() as keyof typeof ORDER_TRANSITIONS]) if (!seen.has(n)) { seen.add(n); todo.push(n); }
    expect([...seen].sort()).toEqual([...ORDER_STATUSES].sort());
  });
});

describe('opening hours', () => {
  // 2025-06-02 is a Monday. 12:00 UTC = 17:30 in India.
  const at = (iso: string) => new Date(iso);
  const hours = { mon: [{ open: '10:00', close: '23:00' }], tue: [{ open: '18:00', close: '02:00' }] };
  it('uses the shop time zone, not the server time zone', () => {
    expect(isOpenNow(hours, at('2025-06-02T05:00:00Z'))).toBe(true);   // 10:30 in India
    expect(isOpenNow(hours, at('2025-06-02T04:00:00Z'))).toBe(false);  // 09:30 in India
    // the same instant is 05:00 in UTC (closed) but 10:30 in India (open): the zone decides
    expect(isOpenNow(hours, at('2025-06-02T05:00:00Z'), 'UTC')).toBe(false);
    expect(isOpenNow(hours, at('2025-06-02T05:00:00Z'), 'Asia/Kolkata')).toBe(true);
  });
  it('handles ranges that run past midnight', () => {
    expect(isOpenNow(hours, at('2025-06-03T13:00:00Z'))).toBe(true);   // Tue 18:30 in India
    expect(isOpenNow(hours, at('2025-06-03T19:00:00Z'))).toBe(true);   // Wed 00:30 in India: still Tuesday's late range
    expect(isOpenNow(hours, at('2025-06-03T21:00:00Z'))).toBe(false);  // Wed 02:30 in India
  });
  it('is closed on days with no hours and open all day with ALWAYS_OPEN', () => {
    expect(isOpenNow(hours, at('2025-06-04T08:00:00Z'))).toBe(false);
    expect(isOpenNow(ALWAYS_OPEN, at('2025-06-04T08:00:00Z'))).toBe(true);
  });
  it('validates hours', () => {
    expect(sanitizeHours({ mon: [{ open: '9:00', close: '22:00' }] }).errors).toHaveLength(1);
    expect(sanitizeHours({ mon: [{ open: '10:00', close: '10:00' }] }).errors).toHaveLength(1);
    expect(sanitizeHours({ mon: [{ open: '10:00', close: '22:00' }] }).errors).toEqual([]);
  });
});

describe('phone numbers', () => {
  it.each([['98765 43210', '+919876543210'], ['+91 98765-43210', '+919876543210'], ['09876543210', '+919876543210'], ['919876543210', '+919876543210']])('accepts %s', (i, o) => { expect(normalizePhone(i)).toBe(o); });
  it.each(['12345', '5876543210', '+1 415 555 0100', 'abcdefghij', ''])('rejects %s', (i) => { expect(normalizePhone(i)).toBeNull(); });
});

describe('distance and settings', () => {
  it('measures real distances', () => {
    expect(distanceKm({ lat: 17.385, lng: 78.4867 }, { lat: 17.385, lng: 78.4867 })).toBe(0);
    expect(distanceKm({ lat: 17.385, lng: 78.4867 }, { lat: 17.4399, lng: 78.4983 })).toBeGreaterThan(5.5);  // Hyderabad centre to Secunderabad
    expect(distanceKm({ lat: 17.385, lng: 78.4867 }, { lat: 17.4399, lng: 78.4983 })).toBeLessThan(7);
  });
  it('allows only cash on delivery for now, even if a gateway is switched on in the settings', () => {
    expect(availablePaymentMethods(DEFAULT_COMMERCE)).toEqual(['cod']);
    expect(availablePaymentMethods({ ...DEFAULT_COMMERCE, paymentMethods: { cod: true, razorpay: true, stripe: true } })).toEqual(['cod']);
    expect(sanitizeCommerce({ paymentMethods: { cod: false, razorpay: true } }).errors[0]).toMatch(/At least one payment method/);
  });
  it('validates settings and keeps defaults for what is not given', () => {
    const ok = sanitizeCommerce({ taxPercent: 18, tipOptions: [3000, 0, 3000, 1000] });
    expect(ok.errors).toEqual([]);
    expect(ok.value).toMatchObject({ taxPercent: 18, tipOptions: [0, 1000, 3000], deliveryBaseFee: 3000, symbol: '₹' });
    for (const bad of [{ taxPercent: 90 }, { deliveryBaseFee: -1 }, { deliveryBaseFee: 10.5 }, { maxQtyPerItem: 0 }, { tipOptions: [1.5] }, { timezone: 'Mars/Base' }])
      expect(sanitizeCommerce(bad).errors.length).toBeGreaterThan(0);
  });
});
