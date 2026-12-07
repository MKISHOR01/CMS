import React, { useEffect, useState } from 'react';
import { ActivityIndicator, Image, Linking, Pressable, ScrollView, Text, View } from 'react-native';
import { PublicRecord, RecordFieldDef, Theme } from '@cms/shared';
import { API, optimizeImage } from './api';
interface One { model: { key: string; name: string; pluralName: string; fields: RecordFieldDef[]; titleField: string; imageField: string | null }; item: PublicRecord }
/** One record of a custom collection (opened from a "Data list" section). */
export function RecordScreen({ model, slug, theme }: { model: string; slug: string; theme: Theme }) {
  const [d, setD] = useState<One | null>(null); const [err, setErr] = useState('');
  useEffect(() => {
    let live = true;
    fetch(`${API}/public/data/${encodeURIComponent(model)}/${encodeURIComponent(slug)}`).then(async (r) => { if (!r.ok) throw new Error('This page is no longer available'); return r.json(); })
      .then((x) => live && setD(x)).catch((e) => live && setErr(e.message || 'Cannot load this page'));
    return () => { live = false; };
  }, [model, slug]);
  if (err) return <View style={{ padding: 30 }}><Text style={{ color: theme.danger }}>{err}</Text></View>;
  if (!d) return <View style={{ padding: 30 }}><ActivityIndicator /></View>;
  const { item, model: m } = d;
  const shown = m.fields.filter((f) => f.name !== m.titleField && f.name !== m.imageField && item.data[f.name] !== null && item.data[f.name] !== undefined && item.data[f.name] !== '');
  return (
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {!!item.image && <Image source={{ uri: optimizeImage(item.image, 1000) }} style={{ width: '100%', height: 220, borderRadius: theme.radius, backgroundColor: '#e2e8f0' }} resizeMode="cover" />}
      <Text accessibilityRole="header" style={{ fontSize: 24, fontWeight: '800', color: theme.text }}>{item.title}</Text>
      {shown.map((f) => {
        const v = item.data[f.name];
        const link = (f.type === 'url' && /^https?:\/\//i.test(String(v))) ? String(v) : f.type === 'email' ? `mailto:${v}` : null;
        return (
          <View key={f.name} style={{ gap: 2 }}>
            <Text style={{ color: theme.mutedText, fontSize: 12 }}>{f.label}</Text>
            {f.type === 'image' ? <Image source={{ uri: optimizeImage(String(v), 800) }} style={{ width: '100%', height: 160, borderRadius: theme.radius }} resizeMode="cover" />
              : link ? <Pressable onPress={() => Linking.openURL(link).catch(() => undefined)}><Text style={{ color: theme.primary }}>{String(v)}</Text></Pressable>
              : <Text style={{ color: theme.text }}>{f.type === 'boolean' ? (v ? 'Yes' : 'No') : String(v)}</Text>}
          </View>
        );
      })}
    </ScrollView>
  );
}
