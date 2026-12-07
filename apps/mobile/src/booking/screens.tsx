import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Alert, FlatList, Pressable, ScrollView, Text, View } from 'react-native';
import { BOOKING_STATUS_LABEL, BookableServiceDto, BookingDto, Slot, addDays, formatMoney } from '@cms/shared';
import { accountApi, bookingsApi, useAccount } from '../account';
import { Btn, Err, Field, Pic } from '../shop/ui';
import type { Nav, Route } from '../shop/screens';

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
/** "2026-03-02" to { dow: 'Mon', day: 2, month: 'Mar' } without needing date formatting support in the phone's JS engine. */
const parts = (d: string) => { const [y, m, dd] = d.split('-').map(Number); return { dow: DAYS[new Date(Date.UTC(y, m - 1, dd)).getUTCDay()], day: dd, month: MONTHS[m - 1] }; };

const Muted = ({ children }: { children: React.ReactNode }) => { const { theme } = useAccount(); return <Text style={{ color: theme.mutedText }}>{children}</Text>; };
const Card = ({ children }: { children: React.ReactNode }) => { const { theme } = useAccount(); return <View style={{ backgroundColor: theme.surface, borderRadius: theme.radius, borderWidth: 1, borderColor: '#0001', padding: 14, gap: 6 }}>{children}</View>; };
const H = ({ children }: { children: React.ReactNode }) => { const { theme } = useAccount(); return <Text accessibilityRole="header" style={{ fontSize: 22, fontWeight: '800', color: theme.text }}>{children}</Text>; };
function useLoad<T>(fn: () => Promise<T>, deps: unknown[]) {
  const [data, setData] = useState<T | null>(null); const [err, setErr] = useState('');
  const run = useCallback(() => { setErr(''); fn().then(setData).catch((e) => setErr(e.message)); }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(run, [run]);
  return { data, err, reload: run, setData };
}
const Wait = ({ err, retry }: { err: string; retry: () => void }) => (
  <View style={{ padding: 30, alignItems: 'center', gap: 10 }}>{err ? <><Err text={err} /><Btn label="Try again" outline onPress={retry} /></> : <ActivityIndicator />}</View>
);
export function NeedLogin({ nav, then }: { nav: Nav; then: Route }) {
  return <View style={{ padding: 30, gap: 12 }}><H>Please log in</H><Muted>Log in with your phone number to continue.</Muted><Btn label="Log in" onPress={() => nav.go({ name: 'login', then })} /></View>;
}

/* ------------------------------- all services ------------------------------- */
export function ServicesScreen({ nav }: { nav: Nav }) {
  const { theme } = useAccount();
  const { data, err, reload } = useLoad(() => bookingsApi<BookableServiceDto[]>('/services'), []);
  return (
    <FlatList data={data ?? []} keyExtractor={(s) => s.id} contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={<H>Book a service</H>}
      ListEmptyComponent={!data || err ? <Wait err={err} retry={reload} /> : <View style={{ padding: 30 }}><Muted>Nothing to book yet. Please check back soon.</Muted></View>}
      renderItem={({ item: s }) => <ServiceTile s={s} onPress={() => nav.go({ name: 'service', slug: s.slug })} theme={theme} />} />
  );
}
export function ServiceTile({ s, onPress, width, theme }: { s: BookableServiceDto; onPress: () => void; width?: number; theme: { surface: string; radius: number; text: string; mutedText: string } }) {
  return (
    <Pressable accessibilityRole="button" onPress={onPress} style={{ width, backgroundColor: theme.surface, borderRadius: theme.radius, overflow: 'hidden', borderWidth: 1, borderColor: '#0001' }}>
      {!!s.image && <Pic uri={s.image} style={{ width: '100%', height: 130 }} />}
      <View style={{ padding: 12 }}><Text style={{ fontWeight: '700', fontSize: 16, color: theme.text }}>{s.name}</Text><Text style={{ color: theme.mutedText, fontSize: 13 }}>{s.durationMin} min · {s.price ? formatMoney(s.price) : 'Free'}</Text></View>
    </Pressable>
  );
}

/* ----------------------------- one service: pick a time ----------------------------- */
type Svc = BookableServiceDto & { timezone: string; maxDaysAhead: number; today: string };
export function ServiceScreen({ slug, nav }: { slug: string; nav: Nav }) {
  const { theme, customer, ready } = useAccount();
  const { data: s, err, reload } = useLoad(() => bookingsApi<Svc>(`/services/${encodeURIComponent(slug)}`), [slug]);
  const [date, setDate] = useState(''); const [slots, setSlots] = useState<Slot[] | null>(null); const [picked, setPicked] = useState<Slot | null>(null);
  const [note, setNote] = useState(''); const [problem, setProblem] = useState(''); const [busy, setBusy] = useState(false); const [done, setDone] = useState<BookingDto | null>(null);
  useEffect(() => { if (s && !date) setDate(addDays(s.today, 1)); }, [s, date]);
  const loadSlots = useCallback(() => {
    if (!s || !date) return Promise.resolve();
    return bookingsApi<{ slots: Slot[] }>(`/services/${encodeURIComponent(s.id)}/slots?date=${date}`).then((r) => setSlots(r.slots)).catch((e) => { setSlots([]); setProblem(e.message); });
  }, [s, date]);
  useEffect(() => { setSlots(null); setPicked(null); setProblem(''); loadSlots(); }, [loadSlots]);
  if (!s) return <Wait err={err} retry={reload} />;
  async function confirm() {
    if (!picked || !s) return;
    setBusy(true); setProblem('');
    try { setDone(await bookingsApi<BookingDto>('', { body: { serviceId: s.id, startsAt: picked.startsAt, note: note.trim() || undefined } })); }
    catch (e: any) { setProblem(e.message); setPicked(null); loadSlots(); }
    setBusy(false);
  }
  if (done) return (
    <ScrollView contentContainerStyle={{ padding: 20, gap: 12, alignItems: 'center' }}>
      <Text style={{ fontSize: 44 }}>✓</Text>
      <H>{done.status === 'confirmed' ? 'You are booked' : 'Request received'}</H>
      <Text style={{ color: theme.text, textAlign: 'center' }}>{done.service.name}{'\n'}{done.whenLabel}</Text>
      <Muted>{done.status === 'confirmed' ? `Reference ${done.number}` : `Reference ${done.number}. We will confirm it shortly.`}</Muted>
      <Btn label="See my bookings" onPress={() => nav.replace({ name: 'my-bookings' })} />
    </ScrollView>
  );
  const days = Array.from({ length: Math.min(s.maxDaysAhead, 60) }, (_, i) => addDays(s.today, i + 1));
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 14 }} keyboardShouldPersistTaps="handled">
      {!!s.image && <Pic uri={s.image} style={{ width: '100%', height: 170, borderRadius: theme.radius }} />}
      <H>{s.name}</H>
      <Muted>{s.durationMin} minutes · {s.price ? formatMoney(s.price) : 'Free'}</Muted>
      {!!s.description && <Text style={{ color: theme.text }}>{s.description}</Text>}
      <Text style={{ fontWeight: '800', color: theme.text }}>Choose a day</Text>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {days.map((d) => { const p = parts(d); const on = d === date; return (
          <Pressable key={d} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setDate(d)} style={{ width: 62, alignItems: 'center', paddingVertical: 8, borderRadius: theme.radius, borderWidth: 1, borderColor: theme.primary, backgroundColor: on ? theme.primary : 'transparent' }}>
            <Text style={{ color: on ? '#fff' : theme.mutedText, fontSize: 12 }}>{p.dow}</Text><Text style={{ color: on ? '#fff' : theme.text, fontWeight: '800', fontSize: 18 }}>{p.day}</Text><Text style={{ color: on ? '#fff' : theme.mutedText, fontSize: 12 }}>{p.month}</Text>
          </Pressable>); })}
      </ScrollView>
      <Text style={{ fontWeight: '800', color: theme.text }}>Choose a time <Text style={{ fontWeight: '400', color: theme.mutedText, fontSize: 12 }}>({s.timezone})</Text></Text>
      {slots === null ? <ActivityIndicator /> : slots.length === 0 ? <Muted>No times are free on this day. Try another day.</Muted> : (
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {slots.map((x) => { const on = picked?.startsAt === x.startsAt; return (
            <Pressable key={x.startsAt} accessibilityRole="button" accessibilityState={{ selected: on }} onPress={() => setPicked(x)} style={{ paddingHorizontal: 16, paddingVertical: 8, borderRadius: 999, borderWidth: 1, borderColor: theme.primary, backgroundColor: on ? theme.primary : 'transparent' }}>
              <Text style={{ color: on ? '#fff' : theme.primary }}>{x.label}</Text>
            </Pressable>); })}
        </View>
      )}
      {picked && (ready && !customer
        ? <Btn label="Log in to book" onPress={() => nav.go({ name: 'login', then: { name: 'service', slug } })} />
        : <><Field label="Note (optional)" value={note} onChangeText={setNote} maxLength={500} multiline /><Btn label="Confirm booking" busy={busy} onPress={confirm} /></>)}
      <Err text={problem} />
    </ScrollView>
  );
}

/* --------------------------------- my bookings --------------------------------- */
export function MyBookingsScreen({ nav }: { nav: Nav }) {
  const { theme, customer, ready } = useAccount();
  const { data, err, reload } = useLoad(() => (customer ? bookingsApi<BookingDto[]>('/mine') : Promise.resolve([] as BookingDto[])), [customer?.id]);
  if (ready && !customer) return <NeedLogin nav={nav} then={{ name: 'my-bookings' }} />;
  if (!data) return <Wait err={err} retry={reload} />;
  const cancel = (b: BookingDto) => Alert.alert('Cancel this booking?', `${b.service.name}, ${b.whenLabel}`, [{ text: 'No' }, { text: 'Cancel booking', style: 'destructive', onPress: () => bookingsApi(`/${b.id}/cancel`, { body: {} }).then(reload).catch((e) => Alert.alert('Could not cancel', e.message)) }]);
  return (
    <FlatList data={data} keyExtractor={(b) => b.id} contentContainerStyle={{ padding: 16, gap: 12 }}
      ListHeaderComponent={<H>My bookings</H>}
      ListEmptyComponent={<View style={{ padding: 30, gap: 10 }}><Muted>No bookings yet.</Muted><Btn label="Book a service" onPress={() => nav.go({ name: 'services' })} /></View>}
      renderItem={({ item: b }) => (
        <Card>
          <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
            <Text style={{ fontWeight: '800', color: theme.text, flex: 1 }}>{b.service.name}</Text>
            <Text style={{ fontWeight: '700', color: b.status === 'cancelled' || b.status === 'no_show' ? '#b91c1c' : b.status === 'confirmed' ? '#15803d' : theme.mutedText }}>{BOOKING_STATUS_LABEL[b.status]}</Text>
          </View>
          <Text style={{ color: theme.text }}>{b.whenLabel}</Text>
          <Muted>{b.number} · {b.durationMin} min · {b.price ? formatMoney(b.price) : 'Free'}</Muted>
          {!!b.cancelReason && <Text style={{ color: '#b91c1c' }}>Reason: {b.cancelReason}</Text>}
          {b.canCancel && <Btn label="Cancel booking" outline danger onPress={() => cancel(b)} />}
        </Card>
      )} />
  );
}

/* --------------------------- account (when there is no shop) --------------------------- */
export function PlainAccountScreen({ nav, bookingsOn }: { nav: Nav; bookingsOn: boolean }) {
  const { theme, customer, ready, refreshCustomer, signOut } = useAccount();
  const [name, setName] = useState(customer?.name ?? ''); const [email, setEmail] = useState(customer?.email ?? ''); const [msg, setMsg] = useState('');
  useEffect(() => { if (customer) { setName(customer.name ?? ''); setEmail(customer.email ?? ''); } }, [customer]);
  if (ready && !customer) return <NeedLogin nav={nav} then={{ name: 'account' }} />;
  if (!customer) return <Wait err="" retry={() => undefined} />;
  async function save() { try { await accountApi('/me', { method: 'PATCH', body: { name: name || undefined, email: email || undefined } }); await refreshCustomer(); setMsg('Saved'); } catch (e: any) { setMsg(e.message); } }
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
      {bookingsOn && <Btn label="My bookings" outline onPress={() => nav.go({ name: 'my-bookings' })} />}
      <Btn label="Log out" outline onPress={async () => { await signOut(); nav.home(); }} />
      <Btn label="Log out on every device" outline danger onPress={() => Alert.alert('Log out everywhere?', undefined, [{ text: 'No' }, { text: 'Log out', style: 'destructive', onPress: async () => { await accountApi('/logout-all', { body: {} }).catch(() => undefined); await signOut(); nav.home(); } }])} />
      <Text style={{ color: theme.mutedText, fontSize: 12, textAlign: 'center' }}>Signed in as {customer.phone}</Text>
    </ScrollView>
  );
}
