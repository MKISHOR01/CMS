import React from 'react';
import { ActivityIndicator, Image, Pressable, StyleSheet, Text, TextInput, TextInputProps, View } from 'react-native';
import { RestaurantCard as Card, formatMoney } from '@cms/shared';
import { useAccount } from '../account';
import { optimizeImage } from '../api';

export const Pic = ({ uri, style }: { uri?: string | null; style: any }) =>
  uri ? <Image source={{ uri: optimizeImage(uri, 800) }} style={style} resizeMode="cover" /> : <View style={[style, { backgroundColor: '#e2e8f0' }]} />;

export const Btn = ({ label, onPress, busy, outline, danger, disabled }: { label: string; onPress: () => void; busy?: boolean; outline?: boolean; danger?: boolean; disabled?: boolean }) => {
  const { theme } = useAccount();
  const c = danger ? '#b91c1c' : theme.primary;
  return (
    <Pressable accessibilityRole="button" disabled={busy || disabled} onPress={onPress}
      style={{ padding: 14, borderRadius: theme.radius, alignItems: 'center', backgroundColor: outline ? 'transparent' : c, borderWidth: outline ? 1 : 0, borderColor: c, opacity: busy || disabled ? 0.5 : 1 }}>
      {busy ? <ActivityIndicator color={outline ? c : '#fff'} /> : <Text style={{ color: outline ? c : '#fff', fontWeight: '800', fontSize: 15 }}>{label}</Text>}
    </Pressable>
  );
};

export const Field = (p: TextInputProps & { label: string }) => {
  const { theme } = useAccount();
  const { label, ...rest } = p;
  return (
    <View style={{ gap: 4 }}>
      <Text style={{ color: theme.mutedText, fontSize: 13 }}>{label}</Text>
      <TextInput placeholderTextColor="#94a3b8" {...rest} style={{ borderWidth: 1, borderColor: '#0003', borderRadius: theme.radius, padding: 10, color: theme.text, backgroundColor: theme.background }} />
    </View>
  );
};

export const Err = ({ text }: { text: string }) => (text ? <Text accessibilityRole="alert" style={{ color: '#b91c1c' }}>{text}</Text> : null);

export const VegMark = ({ veg }: { veg: boolean }) => (
  <View accessibilityLabel={veg ? 'Vegetarian' : 'Non-vegetarian'} style={{ width: 14, height: 14, borderWidth: 2, borderColor: veg ? '#15803d' : '#b91c1c', alignItems: 'center', justifyContent: 'center' }}>
    <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: veg ? '#15803d' : '#b91c1c' }} />
  </View>
);

export function RestaurantTile({ r, onPress, width }: { r: Card; onPress: () => void; width?: number }) {
  const { theme } = useAccount();
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={{ width, backgroundColor: theme.surface, borderRadius: theme.radius, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#0003', opacity: r.open ? 1 : 0.65 }}>
      <View>
        <Pic uri={r.image} style={{ height: 140, width: '100%' }} />
        {!r.open && <Text style={{ position: 'absolute', left: 8, top: 8, backgroundColor: '#000a', color: '#fff', fontSize: 12, paddingHorizontal: 8, paddingVertical: 2, borderRadius: 10, overflow: 'hidden' }}>Closed now</Text>}
        {r.isVeg && <Text style={{ position: 'absolute', right: 8, top: 8, backgroundColor: '#fff', color: '#15803d', fontSize: 11, fontWeight: '700', paddingHorizontal: 6, paddingVertical: 2, borderRadius: 4, overflow: 'hidden' }}>PURE VEG</Text>}
      </View>
      <View style={{ padding: 12, gap: 2 }}>
        <View style={{ flexDirection: 'row', justifyContent: 'space-between', gap: 8 }}>
          <Text numberOfLines={1} style={{ fontSize: 16, fontWeight: '700', color: theme.text, flex: 1 }}>{r.name}</Text>
          {r.ratingCount > 0 && <Text style={{ backgroundColor: r.rating >= 4 ? '#15803d' : '#ca8a04', color: '#fff', fontSize: 12, fontWeight: '700', paddingHorizontal: 6, borderRadius: 6, overflow: 'hidden' }}>★ {r.rating.toFixed(1)}</Text>}
        </View>
        <Text numberOfLines={1} style={{ color: theme.mutedText, fontSize: 13 }}>{r.cuisines.join(', ')}</Text>
        <Text style={{ color: theme.mutedText, fontSize: 12 }}>{r.etaMinutes} mins · {formatMoney(r.costForTwo)} for two{r.distanceKm != null ? ` · ${r.distanceKm} km` : ''}</Text>
      </View>
    </Pressable>
  );
}
