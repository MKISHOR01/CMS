import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Modal, Pressable, ScrollView, Text, View } from 'react-native';
import {
  AddressDto, MenuItemDto, ORDER_STATUS_LABEL, OrderDto, OrderStatus, RestaurantCard, RestaurantDetail,
  formatMoney, isActiveOrder, normalizePhone, priceLine,
} from '@cms/shared';
import { ShopError, shopApi } from './api';
import { useShop } from './store';
import { accountApi, useAccount } from '../account';
import { Btn, Err, Field, Pic, RestaurantTile, VegMark } from './ui';

export type Route =
  | { name: 'restaurants'; cuisine?: string; q?: string }
  | { name: 'restaurant'; slug: string }
  | { name: 'search' } | { name: 'cart' } | { name: 'orders' } | { name: 'order'; id: string }
  | { name: 'account' } | { name: 'login'; then?: Route }
  | { name: 'services' } | { name: 'service'; slug: string } | { name: 'my-bookings' };
export interface Nav { go: (r: Route) => void; back: () => void; replace: (r: Route) => void; home: () => void }

const Muted = ({ children }: { children: React.ReactNode }) => { const { theme } = useAccount(); return <Text style={{ color: theme.mutedText }}>{children}</Text>; };
const Card = ({ children }: { children: React.ReactNode }) => { const { theme } = useAccount(); return <View style={{ backgroundColor: theme.surface, borderRadius: theme.radius, borderWidth: 1, borderColor: '#0001', padding: 14, gap: 6 }}>{children}</View>; };
const H = ({ children }: { children: React.ReactNode }) => { const { theme } = useAccount(); return <Text style={{ fontSize: 22, fontWeight: '800', color: theme.text }}>{children}</Text>; };

/** Loads once and shows a spinner or the error with a retry. */
function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState('');
  const run = useCallback(() => { setErr(''); fn().then(setData).catch((e) => setErr(e.message)); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(run, [run]);
  return { data, err, reload: run, setData };
}
const Wait = ({ err, retry }: { err: string; retry: () => void }) => (
  <View style={{ padding: 30, alignItems: 'center', gap: 10 }}>{err ? <><Err text={err} /><Btn label="Try again" outline onPress={retry} /></> : <ActivityIndicator />}</View>
);

/* ------------------------------ restaurants ------------------------------ */
export function RestaurantsScreen({ route, nav }: { route: Extract<Route, { name: 'restaurants' }>; nav: Nav }) {
  const { theme } = useShop();
  const [veg, setVeg] = useState(false); const [sort, setSort] = useState('rating');
  const { data, err, reload } = useLoad(() => shopApi<{ items: RestaurantCard[]; total: number }>(
    `/restaurants?pageSize=48&sort=${sort}${veg ? '&veg=1' : ''}${route.cuisine ? `&cuisine=${encodeURIComponent(route.cuisine)}` : ''}${route.q ? `&q=${encodeURIComponent(route.q)}` : ''}`), [veg, sort, route.cuisine, route.q]);
  const chip = (label: string, on: boolean, f: () => void) => (
    <Pressable key={label} onPress={f} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.primary, backgroundColor: on ? theme.primary : 'transparent' }}>
      <Text style={{ color: on ? '#fff' : theme.primary, fontSize: 13 }}>{label}</Text>
    </Pressable>
  );
  return (
    <FlatList data={data?.items ?? []} keyExtractor={(r) => r.id} contentContainerStyle={{ padding: 16, gap: 14 }}
      ListHeaderComponent={<View style={{ gap: 10 }}>
        <H>{route.cuisine ? `${route.cuisine} restaurants` : 'Restaurants near you'}</H>
        <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
          {chip('Pure veg', veg, () => setVeg(!veg))}
          {chip('Top rated', sort === 'rating', () => setSort('rating'))}
          {chip('Fastest', sort === 'eta', () => setSort('eta'))}
          {chip('Cost: low to high', sort === 'cost', () => setSort('cost'))}
        </View>
      </View>}
      ListEmptyComponent={!data || err ? <Wait err={err} retry={reload} /> : <View style={{ padding: 30 }}><Muted>No restaurants match. Try removing a filter.</Muted></View>}
      renderItem={({ item }) => <RestaurantTile r={item} onPress={() => nav.go({ name: 'restaurant', slug: item.slug })} />} />
  );
}

/* -------------------------------- search -------------------------------- */
export function SearchScreen({ nav }: { nav: Nav }) {
  const { theme } = useShop();
  const [q, setQ] = useState(''); const [res, setRes] = useState<{ restaurants: RestaurantCard[]; dishes: any[] } | null>(null); const [err, setErr] = useState('');
  useEffect(() => {
    if (q.trim().length < 2) { setRes(null); return; }
    let live = true;
    const t = setTimeout(() => shopApi(`/search?q=${encodeURIComponent(q.trim())}`).then((r) => { if (live) { setRes(r); setErr(''); } }).catch((e) => live && setErr(e.message)), 300);
    return () => { live = false; clearTimeout(t); };
  }, [q]);
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }} keyboardShouldPersistTaps="handled">
      <Field label="Search restaurants or dishes" value={q} onChangeText={setQ} placeholder="Biryani, pizza, …" autoFocus />
      <Err text={err} />
      {res && res.restaurants.length === 0 && res.dishes.length === 0 && <Muted>Nothing found for “{q}”.</Muted>}
      {res?.restaurants.map((r) => <RestaurantTile key={r.id} r={r} onPress={() => nav.go({ name: 'restaurant', slug: r.slug })} />)}
      {!!res?.dishes.length && <Text style={{ fontWeight: '800', color: theme.text, fontSize: 16 }}>Dishes</Text>}
      {res?.dishes.map((d) => (
        <Pressable key={d.id} onPress={() => nav.go({ name: 'restaurant', slug: d.restaurant.slug })}>
          <Card><View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><VegMark veg={d.isVeg} /><Text style={{ fontWeight: '700', color: theme.text }}>{d.name}</Text></View>
            <Muted>{formatMoney(d.price)} · {d.restaurant.name}</Muted></Card>
        </Pressable>
      ))}
    </ScrollView>
  );
}

/* --------------------------- restaurant + menu --------------------------- */
export function RestaurantScreen({ slug, nav }: { slug: string; nav: Nav }) {
  const { theme, cart, count, subtotal, addLine } = useShop();
  const { data: r, err, reload } = useLoad(() => shopApi<RestaurantDetail>(`/restaurants/${encodeURIComponent(slug)}`), [slug]);
  const [pick, setPick] = useState<MenuItemDto | null>(null);
  if (!r) return <Wait err={err} retry={reload} />;
  const canOrder = r.open && r.acceptingOrders;
  const me = { id: r.id, slug: r.slug, name: r.name };
  async function add(item: MenuItemDto, picked: Record<string, string[]> = {}) {
    let unit: number;
    try { unit = priceLine({ name: item.name, price: item.price, options: item.options }, picked).unit; } catch (e) { Alert.alert('Choose options', (e as Error).message); return; }
    const choiceText = Object.values(picked).flat().join(', ');
    await addLine(me, { itemId: item.id, name: item.name, isVeg: item.isVeg, qty: 1, unit, choices: picked, choiceText });
    setPick(null);
  }
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingBottom: 90 }}>
        <Pic uri={r.image} style={{ height: 170, width: '100%' }} />
        <View style={{ padding: 16, gap: 4 }}>
          <H>{r.name}</H>
          <Muted>{r.cuisines.join(', ')}</Muted>
          <Muted>{r.etaMinutes} mins · {formatMoney(r.costForTwo)} for two{r.ratingCount > 0 ? ` · ★ ${r.rating.toFixed(1)} (${r.ratingCount})` : ''}</Muted>
          {!canOrder && <Text style={{ color: '#b91c1c', fontWeight: '700' }}>{r.open ? 'Not taking orders right now' : 'Closed now. You can look at the menu.'}</Text>}
          {r.minOrder > 0 && <Muted>Minimum order {formatMoney(r.minOrder)}</Muted>}
        </View>
        {r.menu.map((cat) => (
          <View key={cat.id} style={{ paddingHorizontal: 16, gap: 10, marginBottom: 14 }}>
            <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text }}>{cat.name}</Text>
            {cat.items.map((i) => {
              const inCart = cart.restaurant?.id === r.id ? cart.lines.filter((l) => l.itemId === i.id).reduce((n, l) => n + l.qty, 0) : 0;
              return (
                <View key={i.id} style={{ flexDirection: 'row', gap: 12, opacity: i.available ? 1 : 0.5, borderBottomWidth: 1, borderColor: '#0001', paddingBottom: 10 }}>
                  <View style={{ flex: 1, gap: 2 }}>
                    <View style={{ flexDirection: 'row', gap: 6, alignItems: 'center' }}><VegMark veg={i.isVeg} />{i.bestseller && <Text style={{ color: '#ca8a04', fontSize: 11, fontWeight: '700' }}>BESTSELLER</Text>}</View>
                    <Text style={{ fontWeight: '700', color: theme.text, fontSize: 15 }}>{i.name}</Text>
                    <Text style={{ color: theme.text }}>{formatMoney(i.price)}</Text>
                    {!!i.description && <Text numberOfLines={2} style={{ color: theme.mutedText, fontSize: 12 }}>{i.description}</Text>}
                  </View>
                  <View style={{ alignItems: 'center', gap: 6 }}>
                    {i.image && <Pic uri={i.image} style={{ width: 90, height: 80, borderRadius: 8 }} />}
                    <Pressable disabled={!i.available || !canOrder} accessibilityRole="button" accessibilityLabel={`Add ${i.name}`}
                      onPress={() => (i.options.length ? setPick(i) : add(i))}
                      style={{ paddingHorizontal: 18, paddingVertical: 6, borderRadius: 8, borderWidth: 1, borderColor: theme.primary, opacity: !i.available || !canOrder ? 0.4 : 1 }}>
                      <Text style={{ color: theme.primary, fontWeight: '800' }}>{!i.available ? 'SOLD OUT' : inCart ? `ADD (${inCart})` : 'ADD'}</Text>
                    </Pressable>
                  </View>
                </View>
              );
            })}
          </View>
        ))}
      </ScrollView>
      {count > 0 && cart.restaurant?.id === r.id && (
        <Pressable onPress={() => nav.go({ name: 'cart' })} style={{ position: 'absolute', left: 12, right: 12, bottom: 12, padding: 14, borderRadius: theme.radius, backgroundColor: theme.primary, flexDirection: 'row', justifyContent: 'space-between' }}>
          <Text style={{ color: '#fff', fontWeight: '800' }}>{count} item{count > 1 ? 's' : ''} · {formatMoney(subtotal)}</Text><Text style={{ color: '#fff', fontWeight: '800' }}>View cart ›</Text>
        </Pressable>
      )}
      {pick && <OptionSheet item={pick} onClose={() => setPick(null)} onAdd={(p) => add(pick, p)} />}
    </View>
  );
}

function OptionSheet({ item, onClose, onAdd }: { item: MenuItemDto; onClose: () => void; onAdd: (p: Record<string, string[]>) => void }) {
  const { theme } = useShop();
  const [picked, setPicked] = useState<Record<string, string[]>>(() => {
    const init: Record<string, string[]> = {};
    for (const g of item.options) if (g.required && !g.multi && g.choices[0]) init[g.name] = [g.choices[0].name];
    return init;
  });
  const toggle = (g: MenuItemDto['options'][number], name: string) => setPicked((p) => {
    const cur = p[g.name] ?? [];
    if (!g.multi) return { ...p, [g.name]: [name] };
    if (cur.includes(name)) return { ...p, [g.name]: cur.filter((n) => n !== name) };
    if (g.max && cur.length >= g.max) return p;
    return { ...p, [g.name]: [...cur, name] };
  });
  let unit = item.price; let problem = '';
  try { unit = priceLine({ name: item.name, price: item.price, options: item.options }, picked).unit; } catch (e) { problem = (e as Error).message; }
  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: '#0006' }} onPress={onClose} />
      <View style={{ backgroundColor: theme.background, maxHeight: '75%', borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, gap: 10 }}>
        <Text style={{ fontSize: 18, fontWeight: '800', color: theme.text }}>{item.name}</Text>
        <ScrollView contentContainerStyle={{ gap: 14 }}>
          {item.options.map((g) => (
            <View key={g.name} style={{ gap: 6 }}>
              <Text style={{ fontWeight: '700', color: theme.text }}>{g.name}{g.required ? ' (required)' : g.multi ? ` (choose up to ${g.max ?? g.choices.length})` : ''}</Text>
              {g.choices.map((c) => {
                const on = (picked[g.name] ?? []).includes(c.name);
                return (
                  <Pressable key={c.name} onPress={() => toggle(g, c.name)} style={{ flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 8 }}>
                    <Text style={{ color: theme.text }}>{on ? (g.multi ? '☑' : '◉') : (g.multi ? '☐' : '○')}  {c.name}</Text>
                    <Text style={{ color: theme.mutedText }}>{c.price ? `+${formatMoney(c.price)}` : ''}</Text>
                  </Pressable>
                );
              })}
            </View>
          ))}
        </ScrollView>
        <Err text={problem} />
        <Btn label={`Add item · ${formatMoney(unit)}`} disabled={!!problem} onPress={() => onAdd(picked)} />
      </View>
    </Modal>
  );
}

/* ---------------------------------- login ---------------------------------- */
export function LoginScreen({ route, nav }: { route: Extract<Route, { name: 'login' }>; nav: Nav }) {
  const { signIn } = useAccount();
  const [phone, setPhone] = useState(''); const [code, setCode] = useState(''); const [name, setName] = useState('');
  const [step, setStep] = useState<'phone' | 'code'>('phone'); const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  async function send() {
    if (!normalizePhone(phone)) return setErr('Enter a valid 10-digit mobile number');
    setBusy(true); setErr('');
    try { await accountApi('/auth/otp', { body: { phone } }); setStep('code'); } catch (e: any) { setErr(e.message); }
    setBusy(false);
  }
  async function verify() {
    setBusy(true); setErr('');
    try {
      const r = await accountApi('/auth/verify', { body: { phone, code, name: name || undefined } });
      await signIn(r.token, r.customer);
      route.then ? nav.replace(route.then) : nav.home();
    } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 14 }} keyboardShouldPersistTaps="handled">
      <H>Log in with your phone</H>
      <Field label="Mobile number" value={phone} onChangeText={setPhone} keyboardType="phone-pad" placeholder="98765 43210" editable={step === 'phone'} />
      {step === 'code' && <>
        <Field label="6-digit code" value={code} onChangeText={setCode} keyboardType="number-pad" maxLength={6} autoFocus />
        <Field label="Your name (first time only)" value={name} onChangeText={setName} />
      </>}
      <Err text={err} />
      {step === 'phone' ? <Btn label="Send code" busy={busy} onPress={send} /> : <><Btn label="Verify and continue" busy={busy} onPress={verify} /><Btn label="Change number" outline onPress={() => { setStep('phone'); setCode(''); }} /></>}
    </ScrollView>
  );
}
function NeedLogin({ nav, then }: { nav: Nav; then: Route }) {
  return <View style={{ padding: 30, gap: 12, alignItems: 'stretch' }}><H>Please log in</H><Muted>Log in with your phone number to continue.</Muted><Btn label="Log in" onPress={() => nav.go({ name: 'login', then })} /></View>;
}

/* ----------------------------- cart + checkout ----------------------------- */
interface QuoteResult { subtotal: number; deliveryFee: number; tax: number; tip: number; total: number; issues: string[]; etaMinutes: number }
export function CartScreen({ nav }: { nav: Nav }) {
  const { theme, config, cart, setQty, clearCart, customer, ready } = useShop();
  const [addresses, setAddresses] = useState<AddressDto[]>([]); const [addressId, setAddressId] = useState('');
  const [adding, setAdding] = useState(false); const [tip, setTip] = useState(0); const [note, setNote] = useState('');
  const [quote, setQuote] = useState<QuoteResult | null>(null); const [err, setErr] = useState(''); const [placing, setPlacing] = useState(false);
  const loadAddresses = useCallback(async () => {
    const list: AddressDto[] = await shopApi('/addresses');
    setAddresses(list); setAddressId((cur) => (list.some((a) => a.id === cur) ? cur : list.find((a) => a.isDefault)?.id ?? list[0]?.id ?? '')); setAdding(list.length === 0);
  }, []);
  useEffect(() => { if (customer) loadAddresses().catch(() => undefined); }, [customer, loadAddresses]);
  const body = cart.lines.map((l) => ({ itemId: l.itemId, qty: l.qty, choices: l.choices }));
  const sig = JSON.stringify([cart.restaurant?.id, body, addressId, tip]);
  useEffect(() => {
    if (!customer || !cart.restaurant || !cart.lines.length) { setQuote(null); return; }
    let live = true;
    shopApi<QuoteResult>('/quote', { body: { restaurantId: cart.restaurant.id, lines: body, addressId: addressId || undefined, tip } })
      .then((q) => { if (live) { setQuote(q); setErr(''); } })
      .catch((e: ShopError) => { if (live) { setQuote(null); setErr(e.message); } });
    return () => { live = false; };
  }, [sig, customer]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!cart.lines.length) return <View style={{ padding: 40, alignItems: 'center', gap: 10 }}><Text style={{ fontSize: 48 }}>🛒</Text><H>Your cart is empty</H><Muted>Good food is always cooking. Go ahead and order some.</Muted><Btn label="See restaurants" onPress={() => nav.go({ name: 'restaurants' })} /></View>;
  async function place() {
    setPlacing(true); setErr('');
    try {
      const o = await shopApi('/orders', { body: { restaurantId: cart.restaurant!.id, lines: body, addressId, paymentMethod: 'cod', tip, note: note.trim() || undefined } });
      clearCart(); nav.replace({ name: 'order', id: o.id });
    } catch (e: any) { setErr(e.message); setPlacing(false); }
  }
  const row = (l: string, v: string, bold?: boolean) => <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: bold ? theme.text : theme.mutedText, fontWeight: bold ? '800' : '400' }}>{l}</Text><Text style={{ color: theme.text, fontWeight: bold ? '800' : '400' }}>{v}</Text></View>;
  const methods = config?.paymentMethods ?? [{ key: 'cod', label: 'Cash on delivery' }];
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <H>{cart.restaurant?.name}</H>
      <Card>
        {cart.lines.map((l) => (
          <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 4 }}>
            <VegMark veg={l.isVeg} />
            <View style={{ flex: 1 }}><Text style={{ color: theme.text, fontWeight: '600' }}>{l.name}</Text>{!!l.choiceText && <Text style={{ color: theme.mutedText, fontSize: 12 }}>{l.choiceText}</Text>}</View>
            <Pressable accessibilityLabel={`Remove one ${l.name}`} onPress={() => setQty(l.key, l.qty - 1)} style={{ padding: 8 }}><Text style={{ color: theme.primary, fontSize: 18, fontWeight: '800' }}>−</Text></Pressable>
            <Text style={{ color: theme.text, minWidth: 18, textAlign: 'center' }}>{l.qty}</Text>
            <Pressable accessibilityLabel={`Add one ${l.name}`} onPress={() => setQty(l.key, Math.min(l.qty + 1, config?.maxQtyPerItem ?? 20))} style={{ padding: 8 }}><Text style={{ color: theme.primary, fontSize: 18, fontWeight: '800' }}>+</Text></Pressable>
            <Text style={{ color: theme.text, minWidth: 64, textAlign: 'right' }}>{formatMoney(l.unit * l.qty)}</Text>
          </View>
        ))}
        <Pressable onPress={() => Alert.alert('Clear cart?', undefined, [{ text: 'No' }, { text: 'Clear', style: 'destructive', onPress: clearCart }])}><Text style={{ color: '#b91c1c', marginTop: 6 }}>Clear cart</Text></Pressable>
      </Card>
      {ready && !customer ? <NeedLogin nav={nav} then={{ name: 'cart' }} /> : (
        <>
          <Card>
            <Text style={{ fontWeight: '800', color: theme.text }}>Deliver to</Text>
            {addresses.map((a) => (
              <Pressable key={a.id} onPress={() => setAddressId(a.id)} style={{ paddingVertical: 6 }}>
                <Text style={{ color: theme.text }}>{a.id === addressId ? '◉' : '○'}  <Text style={{ fontWeight: '700' }}>{a.label}</Text></Text>
                <Text style={{ color: theme.mutedText, marginLeft: 22, fontSize: 13 }}>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city} {a.pincode}</Text>
              </Pressable>
            ))}
            {adding ? <AddressForm onSaved={async (a) => { await loadAddresses(); setAddressId(a.id); setAdding(false); }} onCancel={addresses.length ? () => setAdding(false) : undefined} />
              : <Pressable onPress={() => setAdding(true)}><Text style={{ color: theme.primary, fontWeight: '700' }}>+ Add a new address</Text></Pressable>}
          </Card>
          <Card>
            <Text style={{ fontWeight: '800', color: theme.text }}>Tip for the delivery partner</Text>
            <View style={{ flexDirection: 'row', gap: 8, flexWrap: 'wrap' }}>
              {[0, ...(config?.tipOptions ?? [])].map((t) => (
                <Pressable key={t} onPress={() => setTip(t)} style={{ paddingHorizontal: 12, paddingVertical: 6, borderRadius: 999, borderWidth: 1, borderColor: theme.primary, backgroundColor: tip === t ? theme.primary : 'transparent' }}>
                  <Text style={{ color: tip === t ? '#fff' : theme.primary }}>{t ? formatMoney(t) : 'No tip'}</Text>
                </Pressable>
              ))}
            </View>
            <Field label="Note for the restaurant (optional)" value={note} onChangeText={setNote} maxLength={200} />
          </Card>
          <Card>
            <Text style={{ fontWeight: '800', color: theme.text }}>Payment</Text>
            {methods.map((m) => <Text key={m.key} style={{ color: theme.text }}>◉  {m.label}</Text>)}
          </Card>
          {quote && <Card>
            {row('Item total', formatMoney(quote.subtotal))}
            {row('Delivery', quote.deliveryFee ? formatMoney(quote.deliveryFee) : 'FREE')}
            {row('Taxes', formatMoney(quote.tax))}
            {quote.tip > 0 && row('Tip', formatMoney(quote.tip))}
            {row('To pay', formatMoney(quote.total), true)}
            {quote.issues.map((i) => <Text key={i} style={{ color: '#b91c1c' }}>{i}</Text>)}
          </Card>}
          <Err text={err} />
          <Btn label={quote ? `Place order · ${formatMoney(quote.total)}` : 'Place order'} busy={placing} disabled={!quote || quote.issues.length > 0 || !addressId} onPress={place} />
        </>
      )}
    </ScrollView>
  );
}

function AddressForm({ onSaved, onCancel }: { onSaved: (a: AddressDto) => void; onCancel?: () => void }) {
  const [f, setF] = useState({ label: 'Home', line1: '', line2: '', landmark: '', city: '', pincode: '' });
  const [err, setErr] = useState(''); const [busy, setBusy] = useState(false);
  const set = (k: keyof typeof f) => (v: string) => setF((p) => ({ ...p, [k]: v }));
  async function save() {
    setErr(''); setBusy(true);
    try { onSaved(await shopApi<AddressDto>('/addresses', { body: { ...f, line2: f.line2 || undefined, landmark: f.landmark || undefined } })); } catch (e: any) { setErr(e.message); setBusy(false); }
  }
  return (
    <View style={{ gap: 8 }}>
      <Field label="Label (Home, Work…)" value={f.label} onChangeText={set('label')} />
      <Field label="House / street" value={f.line1} onChangeText={set('line1')} />
      <Field label="Area (optional)" value={f.line2} onChangeText={set('line2')} />
      <Field label="Landmark (optional)" value={f.landmark} onChangeText={set('landmark')} />
      <Field label="City" value={f.city} onChangeText={set('city')} />
      <Field label="Pincode" value={f.pincode} onChangeText={set('pincode')} keyboardType="number-pad" maxLength={6} />
      <Err text={err} />
      <Btn label="Save address" busy={busy} onPress={save} />
      {onCancel && <Btn label="Cancel" outline onPress={onCancel} />}
    </View>
  );
}

/* --------------------------------- orders --------------------------------- */
export function OrdersScreen({ nav }: { nav: Nav }) {
  const { theme, customer, ready } = useShop();
  const { data, err, reload } = useLoad(() => (customer ? shopApi<OrderDto[]>('/orders') : Promise.resolve([] as OrderDto[])), [customer?.id]);
  if (ready && !customer) return <NeedLogin nav={nav} then={{ name: 'orders' }} />;
  if (!data) return <Wait err={err} retry={reload} />;
  return (
    <FlatList data={data} keyExtractor={(o) => o.id} contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={<H>Your orders</H>}
      ListEmptyComponent={<View style={{ padding: 30, gap: 10 }}><Muted>No orders yet.</Muted><Btn label="See restaurants" onPress={() => nav.go({ name: 'restaurants' })} /></View>}
      renderItem={({ item: o }) => (
        <Pressable onPress={() => nav.go({ name: 'order', id: o.id })}>
          <Card>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ fontWeight: '800', color: theme.text }}>{o.restaurant.name}</Text><Text style={{ color: ['cancelled', 'rejected'].includes(o.status) ? '#b91c1c' : o.status === 'delivered' ? '#15803d' : theme.primary, fontWeight: '700' }}>{ORDER_STATUS_LABEL[o.status]}</Text></View>
            <Muted>{o.items.map((i) => `${i.qty} × ${i.name}`).join(', ')}</Muted>
            <Muted>{o.number} · {formatMoney(o.total)} · {new Date(o.placedAt).toLocaleDateString()}</Muted>
          </Card>
        </Pressable>
      )} />
  );
}

const STEPS: OrderStatus[] = ['placed', 'accepted', 'preparing', 'ready', 'out_for_delivery', 'delivered'];
export function OrderScreen({ id, nav }: { id: string; nav: Nav }) {
  const { theme, addLine, clearCart } = useShop();
  const { data: o, err, reload, setData } = useLoad(() => shopApi<OrderDto>(`/orders/${id}`), [id]);
  const timer = useRef<ReturnType<typeof setInterval> | null>(null);
  // an order in progress refreshes by itself
  useEffect(() => {
    if (!o || !isActiveOrder(o.status)) return;
    timer.current = setInterval(() => shopApi<OrderDto>(`/orders/${id}`).then(setData).catch(() => undefined), 8000);
    return () => { if (timer.current) clearInterval(timer.current); };
  }, [o?.status, id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!o) return <Wait err={err} retry={reload} />;
  const done = ['cancelled', 'rejected'].includes(o.status);
  const idx = STEPS.indexOf(o.status);
  const at = (s: OrderStatus) => o.history.find((h) => h.status === s)?.at;
  function cancel() {
    Alert.alert('Cancel this order?', undefined, [{ text: 'No' }, { text: 'Cancel order', style: 'destructive', onPress: () => shopApi<OrderDto>(`/orders/${id}/cancel`, { method: 'POST', body: {} }).then(setData).catch((e) => Alert.alert('Could not cancel', e.message)) }]);
  }
  async function reorder() {
    clearCart();
    for (const i of o!.items) {
      const choices: Record<string, string[]> = {};
      for (const c of i.choices) (choices[c.group] ??= []).push(c.name);
      await addLine({ id: o!.restaurant.id, slug: o!.restaurant.slug, name: o!.restaurant.name }, { itemId: i.itemId, name: i.name, isVeg: i.isVeg, qty: i.qty, unit: i.unit, choices, choiceText: i.choices.map((c) => c.name).join(', ') });
    }
    nav.go({ name: 'cart' }); // the server re-checks every price and availability when you check out
  }
  const row = (l: string, v: string, bold?: boolean) => <View key={l} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: bold ? theme.text : theme.mutedText, fontWeight: bold ? '800' : '400' }}>{l}</Text><Text style={{ color: theme.text, fontWeight: bold ? '800' : '400' }}>{v}</Text></View>;
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }}>
      <Card>
        <Muted>Order {o.number}</Muted>
        <Text style={{ fontSize: 24, fontWeight: '800', color: done ? '#b91c1c' : o.status === 'delivered' ? '#15803d' : theme.text }}>{ORDER_STATUS_LABEL[o.status]}</Text>
        {isActiveOrder(o.status) && !!o.etaMinutes && <Muted>Estimated time: about {o.etaMinutes} minutes</Muted>}
        {!!o.cancelReason && <Text style={{ color: '#b91c1c' }}>Reason: {o.cancelReason}</Text>}
        {!done && STEPS.map((s, i) => (
          <View key={s} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, opacity: i <= idx ? 1 : 0.4, paddingVertical: 3 }}>
            <View style={{ width: 20, height: 20, borderRadius: 10, backgroundColor: i <= idx ? theme.primary : '#0002', alignItems: 'center', justifyContent: 'center' }}>{i <= idx && <Text style={{ color: '#fff', fontSize: 11 }}>✓</Text>}</View>
            <Text style={{ flex: 1, color: theme.text, fontWeight: i === idx ? '700' : '400' }}>{ORDER_STATUS_LABEL[s]}</Text>
            {!!at(s) && <Text style={{ color: theme.mutedText, fontSize: 12 }}>{new Date(at(s)!).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}</Text>}
          </View>
        ))}
        {o.status === 'placed' && <Btn label="Cancel order" outline danger onPress={cancel} />}
        {!isActiveOrder(o.status) && <Btn label="Order again" onPress={reorder} />}
      </Card>
      <Card>
        <Text style={{ fontWeight: '800', color: theme.text, fontSize: 17 }}>{o.restaurant.name}</Text>
        {o.items.map((i, k) => <View key={k} style={{ flexDirection: 'row', justifyContent: 'space-between' }}><Text style={{ color: theme.text, flex: 1 }}>{i.qty} × {i.name}{i.choices.length ? ` (${i.choices.map((c) => c.name).join(', ')})` : ''}</Text><Text style={{ color: theme.text }}>{formatMoney(i.unit * i.qty)}</Text></View>)}
        {row('Item total', formatMoney(o.subtotal))}
        {row('Delivery', o.deliveryFee ? formatMoney(o.deliveryFee) : 'FREE')}
        {row('Taxes', formatMoney(o.tax))}
        {o.tip > 0 && row('Tip', formatMoney(o.tip))}
        {row('Total', formatMoney(o.total), true)}
        <Muted>{o.paymentMethod === 'cod' ? (o.paymentStatus === 'paid' ? '✓ Paid in cash on delivery' : `Pay ${formatMoney(o.total)} in cash when it arrives`) : o.paymentMethod}</Muted>
      </Card>
      <Card>
        <Text style={{ fontWeight: '800', color: theme.text }}>Delivering to</Text>
        <Text style={{ color: theme.text }}>{o.address.label}</Text>
        <Muted>{o.address.line1}{o.address.line2 ? `, ${o.address.line2}` : ''}, {o.address.city} {o.address.pincode}</Muted>
        {!!o.note && <Muted>Your note: “{o.note}”</Muted>}
      </Card>
    </ScrollView>
  );
}

/* --------------------------------- account --------------------------------- */
export function AccountScreen({ nav }: { nav: Nav }) {
  const { theme, customer, ready, refreshCustomer, signOut } = useShop();
  const [name, setName] = useState(customer?.name ?? ''); const [email, setEmail] = useState(customer?.email ?? ''); const [msg, setMsg] = useState('');
  const [addresses, setAddresses] = useState<AddressDto[]>([]); const [adding, setAdding] = useState(false);
  const load = useCallback(() => shopApi<AddressDto[]>('/addresses').then(setAddresses).catch(() => undefined), []);
  useEffect(() => { if (customer) { load(); setName(customer.name ?? ''); setEmail(customer.email ?? ''); } }, [customer, load]);
  if (ready && !customer) return <NeedLogin nav={nav} then={{ name: 'account' }} />;
  if (!customer) return <Wait err="" retry={() => undefined} />;
  async function save() { try { await shopApi('/me', { method: 'PATCH', body: { name: name || undefined, email: email || undefined } }); await refreshCustomer(); setMsg('Saved'); } catch (e: any) { setMsg(e.message); } }
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      <H>Your account</H>
      <Card>
        <Muted>{customer.phone}</Muted>
        <Field label="Name" value={name} onChangeText={setName} />
        <Field label="Email (optional)" value={email} onChangeText={setEmail} keyboardType="email-address" autoCapitalize="none" />
        {!!msg && <Muted>{msg}</Muted>}
        <Btn label="Save" onPress={save} />
      </Card>
      <Card>
        <Text style={{ fontWeight: '800', color: theme.text }}>Saved addresses</Text>
        {addresses.length === 0 && <Muted>None yet.</Muted>}
        {addresses.map((a) => (
          <View key={a.id} style={{ paddingVertical: 6, gap: 2 }}>
            <Text style={{ color: theme.text, fontWeight: '700' }}>{a.label}{a.isDefault ? ' · default' : ''}</Text>
            <Muted>{a.line1}{a.line2 ? `, ${a.line2}` : ''}, {a.city} {a.pincode}</Muted>
            <Pressable onPress={() => Alert.alert('Delete this address?', undefined, [{ text: 'No' }, { text: 'Delete', style: 'destructive', onPress: () => shopApi(`/addresses/${a.id}`, { method: 'DELETE' }).then(load).catch(() => undefined) }])}><Text style={{ color: '#b91c1c' }}>Delete</Text></Pressable>
          </View>
        ))}
        {adding ? <AddressForm onSaved={() => { setAdding(false); load(); }} onCancel={() => setAdding(false)} /> : <Pressable onPress={() => setAdding(true)}><Text style={{ color: theme.primary, fontWeight: '700' }}>+ Add address</Text></Pressable>}
      </Card>
      <Btn label="Log out" outline onPress={async () => { await signOut(); nav.home(); }} />
      <Btn label="Log out on every device" outline danger onPress={() => Alert.alert('Log out everywhere?', undefined, [{ text: 'No' }, { text: 'Log out', style: 'destructive', onPress: async () => { await shopApi('/logout-all', { body: {} }).catch(() => undefined); await signOut(); nav.home(); } }])} />
    </ScrollView>
  );
}
