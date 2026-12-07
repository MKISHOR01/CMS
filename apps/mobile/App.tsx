import React, { useCallback, useEffect, useRef, useState } from 'react';
import { ActivityIndicator, BackHandler, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DEFAULT_THEME, LANGUAGE_NAMES, PublicConfig, PublicScreen, breakpointFor } from '@cms/shared';
import { fetchConfig, fetchScreen, track } from './src/api';
import { onNotificationOpen, registerForPush } from './src/push';
import { PageTransition } from './src/motion';
import { ScreenView, useWidth } from './src/widgets';
import { RecordScreen } from './src/records';
import { ShopProvider } from './src/shop/store';
import { ShopRoute, ShopTabs, parseBookingLink, parseShopLink, routeTitle } from './src/shop/chrome';
import { AccountProvider } from './src/account';
import type { Nav, Route } from './src/shop/screens';

export default function App() {
  const width = useWidth();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [screen, setScreen] = useState<PublicScreen | null>(null);
  const [error, setError] = useState('');
  // shop pages sit on top of the CMS home screen; the last one is the page on show
  const [stack, setStack] = useState<Route[]>([]);
  // a record of a custom collection, opened from a Data list section
  const [record, setRecord] = useState<{ model: string; slug: string } | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  // what the server has switched on; analytics and push calls are skipped when it is off
  const features = useRef({ analytics: false, push: false });
  const [pushOn, setPushOn] = useState(false);
  const [lang, setLang] = useState<string | undefined>(undefined); // undefined = the site's main language

  const loadConfig = useCallback(async () => {
    try {
      const c = await fetchConfig(lang);
      setConfig(c); setError('');
      features.current = { analytics: !!c.features?.analytics, push: !!c.features?.push };
      setPushOn(features.current.push);
      // first launch: use the phone's language when the site offers it
      if (lang === undefined) {
        const phone = (Intl.DateTimeFormat().resolvedOptions().locale ?? '').slice(0, 2);
        if (phone && phone !== c.site.defaultLanguage && c.site.languages.includes(phone)) setLang(phone);
      }
      setKey((k) => k ?? (c.screens.find((x) => x.key === c.site.homeScreenKey) ? c.site.homeScreenKey : c.screens[0]?.key) ?? null);
    } catch { setError('Cannot reach the server'); }
  }, [lang]);
  const loadScreen = useCallback(async (k: string) => {
    try { setScreen(await fetchScreen(k, lang)); setError(''); if (features.current.analytics) track({ type: 'view', screenKey: k }); } catch { setError(`Screen "${k}" is unavailable`); }
  }, [lang]);

  useEffect(() => { loadConfig(); }, [loadConfig]);
  useEffect(() => { setRecord(null); }, [key, stack.length]);
  // push: register this device, and open the page a tapped notification points to
  useEffect(() => { if (pushOn) registerForPush(lang); }, [lang, pushOn]);
  useEffect(() => onNotificationOpen((k) => setKey(k)), []);
  useEffect(() => { if (key) loadScreen(key); }, [key, loadScreen]);

  // Android back button steps back through app pages
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { if (record) { setRecord(null); return true; } if (stack.length) { setStack((s) => s.slice(0, -1)); return true; } return false; });
    return () => sub.remove();
  }, [stack.length, record]);
  const theme = config?.theme ?? DEFAULT_THEME;
  const onRefresh = async () => { setRefreshing(true); await loadConfig(); if (key) await loadScreen(key); setRefreshing(false); };

  if (!config && !error) return <View style={s.center}><ActivityIndicator /></View>;
  const shopOn = !!config?.features.shop;
  const accountsOn = !!config?.features.accounts;
  const bookingsOn = !!config?.features.bookings;
  const top = stack[stack.length - 1];
  const nav: Nav = {
    go: (r) => setStack((s) => [...s, r]),
    back: () => setStack((s) => s.slice(0, -1)),
    replace: (r) => setStack((s) => (['search', 'cart', 'orders', 'account'].includes(r.name) ? [r] : [...s.slice(0, -1), r])),
    home: () => setStack([]),
  };
  const ctx = { openRecord: (model: string, slug: string) => setRecord({ model, slug }), theme, bp: breakpointFor(width), width, navigate: (k: string) => { const r = shopOn && k.startsWith('shop:') ? parseShopLink(k) : bookingsOn ? parseBookingLink(k) : null; if (r) setStack((s) => [...s, r]); else { setStack([]); setKey(k); } }, track: (widgetId: string, label?: string) => key && features.current.analytics && track({ type: 'click', screenKey: key, widgetId: widgetId || undefined, label }) };
  const languages = config?.site.languages ?? [];
  const current = lang ?? config?.site.defaultLanguage;

  const body = (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.surface }}>
      <StatusBar style="auto" />
      <View style={[s.header, { borderColor: '#0002', backgroundColor: config?.layout.header.backgroundColor || undefined }]}>{(record || (top && (stack.length > 1 || !shopOn || !['search', 'cart', 'orders', 'account'].includes(top.name)))) && <Pressable accessibilityLabel="Back" onPress={() => (record ? setRecord(null) : nav.back())} style={{ paddingRight: 6 }}><Text style={{ fontSize: 22, color: theme.text }}>‹</Text></Pressable>}
        <Text style={{ fontSize: 18, fontWeight: '700', color: config?.layout.header.textColor || theme.text, flex: 1 }}>{record ? '' : top ? routeTitle(top) : screen?.title ?? ''}</Text>
        {accountsOn && !record && (
          <View style={{ flexDirection: 'row', gap: 4 }}>
            {bookingsOn && <Pressable accessibilityRole="button" accessibilityLabel="My bookings" onPress={() => setStack([{ name: 'my-bookings' }])} style={{ padding: 6 }}><Text style={{ fontSize: 18 }}>🧾</Text></Pressable>}
            {!shopOn && <Pressable accessibilityRole="button" accessibilityLabel="Account" onPress={() => setStack([{ name: 'account' }])} style={{ padding: 6 }}><Text style={{ fontSize: 18 }}>👤</Text></Pressable>}
          </View>
        )}
        {languages.length > 1 && (
          <View style={{ flexDirection: 'row', gap: 6 }}>
            {languages.map((l) => (
              <Pressable key={l} accessibilityLabel={LANGUAGE_NAMES[l] ?? l} onPress={() => setLang(l)}
                style={{ paddingHorizontal: 8, paddingVertical: 3, borderRadius: 8, borderWidth: 1, borderColor: theme.primary, backgroundColor: l === current ? theme.primary : 'transparent' }}>
                <Text style={{ color: l === current ? '#fff' : theme.primary, fontSize: 12 }}>{l.toUpperCase()}</Text>
              </Pressable>
            ))}
          </View>
        )}
      </View>
      {record ? <RecordScreen model={record.model} slug={record.slug} theme={theme} /> : top ? <ShopRoute route={top} nav={nav} shopOn={shopOn} bookingsOn={bookingsOn} /> : error ? (
        <ScrollView contentContainerStyle={s.center} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <Text style={{ color: theme.danger }}>{error}</Text><Text style={{ color: theme.mutedText }}>Pull to retry</Text>
        </ScrollView>
      ) : screen ? (
        <PageTransition k={screen.key} type={config?.features.animations ? config.animations.pageTransition : 'none'}>
          <ScreenView widgets={screen.widgets} ctx={ctx} background={screen.background} animations={config?.features.animations ? config.animations : null} />
        </PageTransition>
      ) : <View style={s.center}><ActivityIndicator /></View>}
      {shopOn && <ShopTabs active={top ? (top.name === 'restaurants' || top.name === 'restaurant' || top.name === 'login' ? 'home' : top.name === 'order' ? 'orders' : top.name) : 'home'} nav={nav} />}
      {config && !shopOn && config.screens.length > 1 && (
        <View style={[s.tabs, { borderColor: '#0002' }]}>
          {config.screens.map((sc) => (
            <Pressable key={sc.key} style={s.tab} onPress={() => setKey(sc.key)}>
              <Text style={{ color: sc.key === key ? theme.primary : theme.mutedText, fontWeight: sc.key === key ? '700' : '400' }}>{sc.name}</Text>
            </Pressable>
          ))}
        </View>
      )}
    </SafeAreaView>
  );
  return <AccountProvider theme={theme} enabled={accountsOn}>{shopOn ? <ShopProvider theme={theme}>{body}</ShopProvider> : body}</AccountProvider>;
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  header: { padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
});
