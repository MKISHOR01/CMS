import React, { useCallback, useEffect, useState } from 'react';
import { ActivityIndicator, Pressable, RefreshControl, SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import { StatusBar } from 'expo-status-bar';
import { DEFAULT_THEME, LANGUAGE_NAMES, PublicConfig, PublicScreen, breakpointFor } from '@cms/shared';
import { fetchConfig, fetchScreen, track } from './src/api';
import { onNotificationOpen, registerForPush } from './src/push';
import { ScreenView, useWidth } from './src/widgets';

export default function App() {
  const width = useWidth();
  const [config, setConfig] = useState<PublicConfig | null>(null);
  const [key, setKey] = useState<string | null>(null);
  const [screen, setScreen] = useState<PublicScreen | null>(null);
  const [error, setError] = useState('');
  const [refreshing, setRefreshing] = useState(false);
  const [lang, setLang] = useState<string | undefined>(undefined); // undefined = the site's main language

  const loadConfig = useCallback(async () => {
    try {
      const c = await fetchConfig(lang);
      setConfig(c); setError('');
      // first launch: use the phone's language when the site offers it
      if (lang === undefined) {
        const phone = (Intl.DateTimeFormat().resolvedOptions().locale ?? '').slice(0, 2);
        if (phone && phone !== c.site.defaultLanguage && c.site.languages.includes(phone)) setLang(phone);
      }
      setKey((k) => k ?? (c.screens.find((x) => x.key === c.site.homeScreenKey) ? c.site.homeScreenKey : c.screens[0]?.key) ?? null);
    } catch { setError('Cannot reach the server'); }
  }, [lang]);
  const loadScreen = useCallback(async (k: string) => {
    try { setScreen(await fetchScreen(k, lang)); setError(''); track({ type: 'view', screenKey: k }); } catch { setError(`Screen "${k}" is unavailable`); }
  }, [lang]);

  useEffect(() => { loadConfig(); }, [loadConfig]);
  // push: register this device, and open the page a tapped notification points to
  useEffect(() => { registerForPush(lang); }, [lang]);
  useEffect(() => onNotificationOpen((k) => setKey(k)), []);
  useEffect(() => { if (key) loadScreen(key); }, [key, loadScreen]);

  const theme = config?.theme ?? DEFAULT_THEME;
  const onRefresh = async () => { setRefreshing(true); await loadConfig(); if (key) await loadScreen(key); setRefreshing(false); };

  if (!config && !error) return <View style={s.center}><ActivityIndicator /></View>;
  const ctx = { theme, bp: breakpointFor(width), width, navigate: (k: string) => setKey(k), track: (widgetId: string, label?: string) => key && track({ type: 'click', screenKey: key, widgetId: widgetId || undefined, label }) };
  const languages = config?.site.languages ?? [];
  const current = lang ?? config?.site.defaultLanguage;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: theme.surface }}>
      <StatusBar style="auto" />
      <View style={[s.header, { borderColor: '#0002', backgroundColor: config?.layout.header.backgroundColor || undefined }]}><Text style={{ fontSize: 18, fontWeight: '700', color: config?.layout.header.textColor || theme.text, flex: 1 }}>{screen?.title ?? ''}</Text>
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
      {error ? (
        <ScrollView contentContainerStyle={s.center} refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}>
          <Text style={{ color: theme.danger }}>{error}</Text><Text style={{ color: theme.mutedText }}>Pull to retry</Text>
        </ScrollView>
      ) : screen ? (
        <View style={{ flex: 1 }}><ScreenView widgets={screen.widgets} ctx={ctx} background={screen.background} /></View>
      ) : <View style={s.center}><ActivityIndicator /></View>}
      {config && config.screens.length > 1 && (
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
}

const s = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6 },
  header: { padding: 14, borderBottomWidth: StyleSheet.hairlineWidth, flexDirection: 'row', alignItems: 'center', gap: 10 },
  tabs: { flexDirection: 'row', borderTopWidth: StyleSheet.hairlineWidth },
  tab: { flex: 1, alignItems: 'center', paddingVertical: 14 },
});
