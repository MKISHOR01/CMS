import React, { useEffect, useRef, useState } from 'react';
import {
  Animated, Dimensions, Easing, PanResponder, PixelRatio, FlatList, Image, Linking, Pressable, ScrollView, StyleSheet, Text, View, ViewStyle, useWindowDimensions,
} from 'react-native';
import { Breakpoint, PublicWidget, Theme, isVisibleAt, resolveAnimation, AnimationSettings } from '@cms/shared';
import LottieView from 'lottie-react-native';
import { AnimatedItem, CountText, Parallax, Tap, TypeText, useItem, useReduceMotion } from './motion';
import FormWidget from './FormWidget';
import { RestaurantTile } from './shop/ui';
import { ServiceTile } from './booking/screens';
import { optimizeImage } from './api';

export interface Ctx {
  theme: Theme; bp: Breakpoint; navigate: (screenKey: string) => void; width: number;
  /** counts a tap (anonymous). wid is the section the tap happened in. */
  track?: (widgetId: string, label?: string) => void; wid?: string;
  /** opens one record of a custom collection */
  openRecord?: (model: string, slug: string) => void;
}

const act = (ctx: Ctx, type?: string, value?: string, label?: string) => () => {
  if (type && type !== 'none' && value) ctx.track?.(ctx.wid ?? '', label);
  if (type === 'navigate' && value) ctx.navigate(value);
  else if (type === 'link' && value) Linking.openURL(value).catch(() => undefined);
};

const Img = ({ uri, style }: { uri?: string; style: any }) =>
  uri ? <Image source={{ uri: optimizeImage(uri, Math.round(Dimensions.get('window').width * PixelRatio.get())) }} style={style} resizeMode={style.resizeMode ?? 'cover'} /> : <View style={[style, { backgroundColor: '#e2e8f0' }]} />;

function Button({ label, variant = 'primary', ctx, onPress }: { label: string; variant?: string; ctx: Ctx; onPress: () => void }) {
  const t = ctx.theme;
  const bg = variant === 'primary' ? t.primary : variant === 'secondary' ? t.secondary : 'transparent';
  const it = useItem();
  return (
    <Tap onPress={onPress} feedback={!!it && it.r.hover !== 'none'} style={{ backgroundColor: bg, borderRadius: t.radius, paddingHorizontal: 16, paddingVertical: 10, borderWidth: variant === 'outline' ? 1 : 0, borderColor: t.primary }}>
      <Text style={{ color: variant === 'outline' ? t.primary : '#fff', fontWeight: '600' }}>{label}</Text>
    </Tap>
  );
}

function Carousel({ w, ctx, box }: { w: PublicWidget; ctx: Ctx; box: ViewStyle }) {
  const p = w.props; const items: any[] = p.items ?? [];
  const item = useItem();
  const transition = item?.r.transition ?? 'slide';
  const [i, setI] = useState(0);
  const ref = useRef<FlatList>(null);
  const width = w.style.fullBleed ? ctx.width : ctx.width - ctx.theme.spacing * 2;
  useEffect(() => {
    if (!p.autoplay || items.length < 2) return;
    const t = setInterval(() => {
      setI((cur) => { const n = (cur + 1) % items.length; ref.current?.scrollToIndex({ index: n, animated: true }); return n; });
    }, Math.max(1000, p.intervalMs ?? 4000));
    return () => clearInterval(t);
  }, [p.autoplay, p.intervalMs, items.length]);
  const height = (box.height as number) ?? 180;
  if (transition !== 'slide') return <FxCarousel items={items} p={p} ctx={ctx} box={box} height={height} width={width} transition={transition} ms={item?.r.durationMs ?? 600} />;
  return (
    <View style={[box, { height, padding: 0 }]}>
      <FlatList
        ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} data={items}
        keyExtractor={(_, k) => String(k)} getItemLayout={(_, k) => ({ length: width, offset: width * k, index: k })}
        onMomentumScrollEnd={(e) => setI(Math.round(e.nativeEvent.contentOffset.x / width))}
        renderItem={({ item }) => (
          <Pressable onPress={act(ctx, item.actionType, item.actionValue, item.title)} style={{ width, height }}>
            <Img uri={item.image} style={StyleSheet.absoluteFill} />
            <View style={{ position: 'absolute', left: 12, bottom: 24 }}>
              <Text style={s.onImgTitle}>{item.title}</Text><Text style={s.onImg}>{item.subtitle}</Text>
            </View>
          </Pressable>
        )}
      />
      {p.showDots !== false && (
        <View style={s.dots}>{items.map((_, k) => <View key={k} style={[s.dot, { backgroundColor: k === i ? ctx.theme.primary : '#ffffff99' }]} />)}</View>
      )}
    </View>
  );
}

/** Fade, zoom and flip transitions (the default slide uses the paging list above). Swipe, dots and autoplay included. */
function FxCarousel({ items, p, ctx, box, height, width, transition, ms }: { items: any[]; p: any; ctx: Ctx; box: ViewStyle; height: number; width: number; transition: string; ms: number }) {
  const [i, setI] = useState(0);
  const prev = useRef(0);
  const v = useRef(new Animated.Value(1)).current;
  const go = (n: number) => setI((cur) => (items.length ? (cur + n + items.length) % items.length : 0));
  useEffect(() => {
    if (i === prev.current) return;
    prev.current = i;
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: ms, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [i, ms, v]);
  useEffect(() => {
    if (!p.autoplay || items.length < 2) return;
    const t = setInterval(() => go(1), Math.max(1000, p.intervalMs ?? 4000));
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [p.autoplay, p.intervalMs, items.length]);
  const pan = useRef(PanResponder.create({
    onMoveShouldSetPanResponder: (_, g) => Math.abs(g.dx) > 14 && Math.abs(g.dx) > Math.abs(g.dy),
    onPanResponderRelease: (_, g) => { if (Math.abs(g.dx) > 40) go(g.dx < 0 ? 1 : -1); },
  })).current;
  const item = items[Math.min(i, items.length - 1)];
  if (!item) return <View style={[box, { height }]} />;
  const style: any = transition === 'zoom' ? { opacity: v, transform: [{ scale: v.interpolate({ inputRange: [0, 1], outputRange: [1.15, 1] }) }] }
    : transition === 'flip' ? { opacity: v, transform: [{ perspective: 900 }, { rotateY: v.interpolate({ inputRange: [0, 1], outputRange: ['70deg', '0deg'] }) }] }
    : { opacity: v };
  return (
    <View style={[box, { height, padding: 0 }]} {...pan.panHandlers}>
      <Animated.View style={[{ width, height }, style]}>
        <Pressable onPress={act(ctx, item.actionType, item.actionValue, item.title)} style={{ width, height }}>
          <Img uri={item.image} style={StyleSheet.absoluteFill} />
          <View style={{ position: 'absolute', left: 12, bottom: 24 }}><Text style={s.onImgTitle}>{item.title}</Text><Text style={s.onImg}>{item.subtitle}</Text></View>
        </Pressable>
      </Animated.View>
      {p.showDots !== false && <View style={s.dots}>{items.map((_, k) => <View key={k} style={[s.dot, { backgroundColor: k === i ? ctx.theme.primary : '#ffffff99' }]} />)}</View>}
    </View>
  );
}

function Faq({ items, ctx }: { items: any[]; ctx: Ctx }) {
  const [open, setOpen] = useState<number | null>(null);
  const t = ctx.theme;
  return (
    <View style={{ gap: 8 }}>
      {items.map((it, i) => (
        <Pressable key={i} onPress={() => setOpen(open === i ? null : i)} style={{ backgroundColor: t.surface, borderRadius: t.radius, padding: 12 }}>
          <Text style={{ color: t.text, fontWeight: '600' }}>{open === i ? '− ' : '+ '}{it.question}</Text>
          {open === i && <Text style={{ color: t.mutedText, marginTop: 6 }}>{it.answer}</Text>}
        </Pressable>
      ))}
    </View>
  );
}

function Widget({ w, ctx }: { w: PublicWidget; ctx: Ctx }) {
  const item = useItem();
  const reduce = useReduceMotion();
  const p = w.props ?? {}; const st = w.style ?? {}; const t = ctx.theme;
  const rule = w.responsive?.[ctx.bp] ?? {};
  const box: ViewStyle = {
    backgroundColor: st.backgroundColor, padding: st.padding, margin: st.margin,
    borderRadius: st.borderRadius, height: rule.height ?? st.height, overflow: 'hidden',
    ...(st.fullBleed ? { marginHorizontal: -t.spacing } : {}),
  };
  // responsive columns: phones default to at most 2 unless set explicitly
  const colCount = Math.max(1, rule.columns ?? (ctx.bp === 'mobile' ? Math.min(p.columns ?? 2, 2) : p.columns ?? 2));
  const inner = ctx.width - t.spacing * 2 - (Number(st.padding) || 0) * 2 - (Number(st.margin) || 0) * 2;
  const cellW = (inner - t.spacing * (colCount - 1)) / colCount;
  const items: any[] = p.items ?? [];
  const cardStyle = { backgroundColor: t.surface, borderRadius: t.radius, padding: 14, width: cellW } as const;
  const heading = p.heading ? <Text style={{ fontWeight: '700', fontSize: 20, color: st.textColor ?? t.text, marginBottom: 8 }}>{p.heading}</Text> : null;
  const wrapRow = { flexDirection: 'row', flexWrap: 'wrap', gap: t.spacing } as const;
  const open = (url?: string) => () => { if (url && /^https?:/i.test(url)) Linking.openURL(url).catch(() => undefined); };

  switch (w.type) {
    case 'lottie':
      return p.url && /^https?:\/\//i.test(p.url) ? (
        <View style={[box, { height: undefined }]} accessible accessibilityLabel={p.label || 'Animation'}>
          <LottieView source={{ uri: p.url }} autoPlay={p.autoplay !== false && !reduce} loop={p.loop !== false && !reduce} speed={Number(p.speed) || 1} style={{ width: '100%', height: rule.height ?? st.height ?? 200 }} />
        </View>
      ) : null;
    case 'form': return <View style={[box, { height: undefined, padding: st.padding, backgroundColor: undefined }]}><FormWidget form={p.form} heading={p.heading} description={p.description} theme={t} /></View>;
    case 'hero': {
      const al = p.align === 'right' ? 'flex-end' : p.align === 'center' ? 'center' : 'flex-start';
      return (
        <View style={[box, { minHeight: 260, backgroundColor: st.backgroundColor ?? t.primary, justifyContent: 'center' }]}>
          {!!p.image && <Parallax><Img uri={p.image} style={StyleSheet.absoluteFill} /></Parallax>}
          {!!p.image && <View style={[StyleSheet.absoluteFill, { backgroundColor: `rgba(0,0,0,${Math.min(90, Math.max(0, p.overlay ?? 0)) / 100})` }]} />}
          <View style={{ padding: t.spacing * 2, alignItems: al }}>
            <Text style={{ color: st.textColor ?? '#fff', fontSize: 30, fontWeight: '800', textAlign: p.align }}>{item?.r.textEffect === 'typewriter' && p.title ? <TypeText text={String(p.title)} /> : p.title}</Text>
            {!!p.subtitle && <Text style={{ color: st.textColor ?? '#fff', marginTop: 8, textAlign: p.align }}>{p.subtitle}</Text>}
            <View style={{ flexDirection: 'row', gap: 10, marginTop: 16, flexWrap: 'wrap' }}>
              {!!p.buttonLabel && <Button label={p.buttonLabel} ctx={ctx} onPress={act(ctx, p.actionType, p.actionValue, p.buttonLabel || p.label || p.title)} />}
              {!!p.button2Label && <Button label={p.button2Label} variant="outline" ctx={ctx} onPress={act(ctx, p.action2Type, p.action2Value, p.button2Label)} />}
            </View>
          </View>
        </View>
      );
    }
    case 'cta':
      return (
        <View style={[box, { height: undefined, backgroundColor: st.backgroundColor ?? t.primary, padding: st.padding ?? t.spacing * 2, borderRadius: st.borderRadius ?? t.radius, alignItems: 'center' }]}>
          <Text style={{ color: st.textColor ?? '#fff', fontSize: 22, fontWeight: '700', textAlign: 'center' }}>{p.title}</Text>
          {!!p.text && <Text style={{ color: st.textColor ?? '#fff', marginTop: 6, textAlign: 'center' }}>{p.text}</Text>}
          {!!p.buttonLabel && (
            <Pressable onPress={act(ctx, p.actionType, p.actionValue, p.buttonLabel || p.label || p.title)} style={{ marginTop: 14, backgroundColor: '#fff', borderRadius: t.radius, paddingHorizontal: 18, paddingVertical: 10 }}>
              <Text style={{ color: t.primary, fontWeight: '700' }}>{p.buttonLabel}</Text>
            </Pressable>
          )}
        </View>
      );
    case 'mediaText':
      return (
        <View style={[box, { height: undefined, gap: t.spacing }]}>
          {!!p.image && <Img uri={p.image} style={{ width: '100%', height: 200, borderRadius: st.borderRadius ?? t.radius }} />}
          <Text style={{ color: st.textColor ?? t.text, fontSize: 22, fontWeight: '700' }}>{p.title}</Text>
          <Text style={{ color: st.textColor ?? t.mutedText }}>{p.text}</Text>
          {!!p.buttonLabel && <Button label={p.buttonLabel} ctx={ctx} onPress={act(ctx, p.actionType, p.actionValue, p.buttonLabel || p.label || p.title)} />}
        </View>
      );
    case 'features':
      return (
        <View style={[box, { height: undefined }]}>{heading}
          <View style={wrapRow}>{items.map((it, i) => (
            <View key={i} style={cardStyle}>
              <Text style={{ fontSize: 26 }}>{it.icon}</Text>
              <Text style={{ color: t.text, fontWeight: '700', marginTop: 4 }}>{it.title}</Text>
              <Text style={{ color: t.mutedText }}>{it.subtitle}</Text>
            </View>))}</View>
        </View>
      );
    case 'testimonials':
      return (
        <View style={[box, { height: undefined }]}>{heading}
          <View style={wrapRow}>{items.map((it, i) => (
            <View key={i} style={cardStyle}>
              <Text style={{ color: t.text, fontStyle: 'italic' }}>“{it.quote}”</Text>
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 10 }}>
                {!!it.avatar && <Img uri={it.avatar} style={{ width: 36, height: 36, borderRadius: 18 }} />}
                <View><Text style={{ color: t.text, fontWeight: '700' }}>{it.author}</Text><Text style={{ color: t.mutedText, fontSize: 12 }}>{it.role}</Text></View>
              </View>
            </View>))}</View>
        </View>
      );
    case 'faq': return <View style={[box, { height: undefined }]}>{heading}<Faq items={items} ctx={ctx} /></View>;
    case 'stats':
      return (
        <View style={[box, { height: undefined, ...wrapRow }]}>{items.map((it, i) => (
          <View key={i} style={{ width: cellW, alignItems: 'center' }}>
            <Text style={{ color: st.textColor ?? t.primary, fontSize: 28, fontWeight: '800' }}>{item?.r.textEffect === 'countUp' && it.value ? <CountText text={String(it.value)} /> : it.value}</Text>
            <Text style={{ color: t.mutedText }}>{it.label}</Text>
          </View>))}</View>
      );
    case 'pricing':
      return (
        <View style={[box, { height: undefined }]}>{heading}
          <View style={wrapRow}>{items.map((it, i) => (
            <View key={i} style={[cardStyle, { borderWidth: it.highlight ? 2 : 0, borderColor: t.primary }]}>
              <Text style={{ color: t.text, fontWeight: '700' }}>{it.title}</Text>
              <Text style={{ color: t.text, fontSize: 28, fontWeight: '800' }}>{it.price}<Text style={{ fontSize: 13, fontWeight: '400', color: t.mutedText }}>{it.period}</Text></Text>
              {String(it.features ?? '').split('\n').filter(Boolean).map((f: string, k: number) => <Text key={k} style={{ color: t.mutedText }}>• {f}</Text>)}
              {!!it.buttonLabel && <View style={{ marginTop: 10 }}><Button label={it.buttonLabel} variant={it.highlight ? 'primary' : 'outline'} ctx={ctx} onPress={act(ctx, it.actionType, it.actionValue, it.title)} /></View>}
            </View>))}</View>
        </View>
      );
    case 'gallery':
      return (
        <View style={[box, { height: undefined }]}>
          <View style={[wrapRow, { gap: t.spacing / 2 }]}>{items.map((it, i) => (
            <Pressable key={i} onPress={act(ctx, it.actionType, it.actionValue, it.title)}>
              <Img uri={it.image} style={{ width: (inner - (t.spacing / 2) * (colCount - 1)) / colCount, height: p.imageHeight ?? 160, borderRadius: st.borderRadius ?? t.radius }} />
            </Pressable>))}</View>
        </View>
      );
    case 'cardRail':
      return (
        <View style={[box, { height: undefined }]}>{heading}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing }}>
            {items.map((it, i) => (
              <Pressable key={i} onPress={act(ctx, it.actionType, it.actionValue, it.title)} style={{ width: p.cardWidth ?? 220, backgroundColor: t.surface, borderRadius: t.radius, overflow: 'hidden' }}>
                {!!it.image && <Img uri={it.image} style={{ width: '100%', height: 120 }} />}
                <View style={{ padding: 10 }}><Text style={{ color: t.text, fontWeight: '700' }}>{it.title}</Text>{!!it.subtitle && <Text style={{ color: t.mutedText, fontSize: 12 }}>{it.subtitle}</Text>}</View>
              </Pressable>))}
          </ScrollView>
        </View>
      );
    case 'dataList': {
      if (!items.length) return null;
      const card = (r: any, width?: number) => (
        <Pressable key={r.id} accessibilityRole="button" onPress={() => ctx.openRecord?.(p.model, r.slug)} style={{ width, backgroundColor: t.surface, borderRadius: t.radius, overflow: 'hidden', borderWidth: StyleSheet.hairlineWidth, borderColor: '#0003' }}>
          {!!r.image && <Img uri={r.image} style={{ width: '100%', height: 130 }} />}
          <View style={{ padding: 10 }}><Text style={{ color: t.text, fontWeight: '700' }}>{r.title}</Text>{!!r.subtitle && <Text style={{ color: t.mutedText, fontSize: 12 }}>{r.subtitle}</Text>}</View>
        </Pressable>
      );
      return (
        <View style={[box, { height: undefined }]}>{heading}
          {p.layout === 'rail'
            ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing }}>{items.map((r) => card(r, 230))}</ScrollView>
            : <View style={wrapRow}>{items.map((r) => card(r, cellW))}</View>}
        </View>
      );
    }
    case 'bookableServices': {
      if (!items.length) return null;
      const open = (sv: any) => () => ctx.navigate(`book:${sv.slug}`);
      return (
        <View style={[box, { height: undefined }]}>{heading}
          {p.layout === 'rail'
            ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing }}>{items.map((sv) => <ServiceTile key={sv.id} s={sv} width={230} theme={t} onPress={open(sv)} />)}</ScrollView>
            : <View style={{ gap: t.spacing }}>{items.map((sv) => <ServiceTile key={sv.id} s={sv} theme={t} onPress={open(sv)} />)}</View>}
        </View>
      );
    }
    case 'restaurants':
      if (!items.length) return null;
      return (
        <View style={[box, { height: undefined }]}>{heading}
          {p.layout === 'rail'
            ? <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: t.spacing }}>
                {items.map((r) => <RestaurantTile key={r.id} r={r} width={250} onPress={() => ctx.navigate(`shop:restaurant/${r.slug}`)} />)}
              </ScrollView>
            : <View style={{ gap: t.spacing }}>{items.map((r) => <RestaurantTile key={r.id} r={r} onPress={() => ctx.navigate(`shop:restaurant/${r.slug}`)} />)}</View>}
        </View>
      );
    case 'cuisines':
      if (!items.length) return null;
      return (
        <View style={[box, { height: undefined }]}>{heading}
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 14 }}>
            {items.map((c, i) => (
              <Pressable key={i} accessibilityRole="button" onPress={() => ctx.navigate(`shop:restaurants?cuisine=${encodeURIComponent(c.cuisine ?? c.title)}`)} style={{ width: 76, alignItems: 'center' }}>
                <Img uri={c.image} style={{ width: 76, height: 76, borderRadius: 38 }} />
                <Text numberOfLines={1} style={{ color: t.text, fontSize: 12, marginTop: 4 }}>{c.title}</Text>
              </Pressable>))}
          </ScrollView>
        </View>
      );
    case 'video':
      return (
        <Pressable onPress={open(p.url)} style={[box, { height: undefined, aspectRatio: p.aspect === '4:3' ? 4 / 3 : p.aspect === '1:1' ? 1 : 16 / 9, backgroundColor: '#000', alignItems: 'center', justifyContent: 'center' }]}>
          {!!p.poster && <Img uri={p.poster} style={StyleSheet.absoluteFill} />}
          <View style={{ width: 56, height: 56, borderRadius: 28, backgroundColor: '#000a', alignItems: 'center', justifyContent: 'center' }}><Text style={{ color: '#fff', fontSize: 24 }}>▶</Text></View>
        </Pressable>
      );
    case 'embed': return <View style={[box, { height: undefined }]}><Button label={p.label || 'Open'} ctx={ctx} onPress={open(p.url)} /></View>;
    case 'alert': {
      const c = ({ info: ['#e0f2fe', '#075985'], success: ['#dcfce7', '#166534'], warning: ['#fef9c3', '#854d0e'], error: ['#fee2e2', '#991b1b'] } as Record<string, string[]>)[p.variant] ?? ['#e0f2fe', '#075985'];
      return (
        <View style={[box, { height: undefined, backgroundColor: st.backgroundColor ?? c[0], padding: st.padding ?? 12, borderRadius: st.borderRadius ?? t.radius }]}>
          {!!p.title && <Text style={{ color: st.textColor ?? c[1], fontWeight: '700' }}>{p.title}</Text>}
          <Text style={{ color: st.textColor ?? c[1] }}>{p.text}</Text>
        </View>
      );
    }
    case 'chips':
      return (
        <View style={[box, { height: undefined, flexDirection: 'row', flexWrap: 'wrap', gap: 8, justifyContent: p.align === 'center' ? 'center' : p.align === 'right' ? 'flex-end' : 'flex-start' }]}>
          {items.map((it, i) => (
            <Pressable key={i} onPress={act(ctx, it.actionType, it.actionValue, it.title)} style={{ borderWidth: 1, borderColor: t.primary, borderRadius: 999, paddingHorizontal: 14, paddingVertical: 6, backgroundColor: t.surface }}>
              <Text style={{ color: t.primary }}>{it.title}</Text>
            </Pressable>))}
        </View>
      );
    case 'banner':
      return (
        <Pressable onPress={act(ctx, p.actionType, p.actionValue, p.buttonLabel || p.label || p.title)} style={[box, { minHeight: 120, backgroundColor: st.backgroundColor ?? t.surface }]}>
          {!!p.image && <Parallax><Img uri={p.image} style={StyleSheet.absoluteFill} /></Parallax>}
          <View style={{ padding: t.spacing * 1.5 }}>
            <Text style={[s.bannerTitle, { color: st.textColor ?? (p.image ? '#fff' : t.text) }]}>{p.title}</Text>
            <Text style={{ color: st.textColor ?? (p.image ? '#fff' : t.mutedText) }}>{p.subtitle}</Text>
            {!!p.buttonLabel && <View style={{ marginTop: 8 }}><Button label={p.buttonLabel} ctx={ctx} onPress={act(ctx, p.actionType, p.actionValue, p.buttonLabel || p.label || p.title)} /></View>}
          </View>
        </Pressable>
      );
    case 'carousel': return <Carousel w={w} ctx={ctx} box={box} />;
    case 'text': {
      const size = ({ heading: 26, subheading: 20, body: 15, caption: 12 } as Record<string, number>)[p.variant] ?? 15;
      return <Text style={[box, { fontSize: size, fontWeight: p.variant === 'heading' || p.variant === 'subheading' ? '700' : '400', textAlign: p.align, color: st.textColor ?? (p.variant === 'caption' ? t.mutedText : t.text) }]}>{item?.r.textEffect === 'typewriter' && p.text ? <TypeText text={String(p.text)} /> : p.text}</Text>;
    }
    case 'image':
      return <Pressable onPress={act(ctx, p.actionType, p.actionValue, p.buttonLabel || p.label || p.title)} style={[box, { minHeight: 60 }]}><Img uri={p.src} style={{ width: '100%', height: box.height ?? 180, resizeMode: p.fit }} /></Pressable>;
    case 'button': return <View style={box}><Button label={p.label} variant={p.variant} ctx={ctx} onPress={act(ctx, p.actionType, p.actionValue, p.buttonLabel || p.label || p.title)} /></View>;
    case 'grid': {
      const cols = Math.max(1, rule.columns ?? p.columns ?? 2);
      const gap = t.spacing;
      const inner = ctx.width - t.spacing * 2 - (Number(st.padding) || 0) * 2 - (Number(st.margin) || 0) * 2;
      const cell = (inner - gap * (cols - 1)) / cols;
      return (
        <View style={[box, { height: undefined, flexDirection: 'row', flexWrap: 'wrap', gap }]}>
          {(p.items ?? []).map((it: any, k: number) => (
            <Pressable key={k} onPress={act(ctx, it.actionType, it.actionValue, it.title)} style={{ width: cell, backgroundColor: t.surface, borderRadius: t.radius, overflow: 'hidden' }}>
              {!!it.image && <Img uri={it.image} style={{ width: '100%', height: 90 }} />}
              <View style={{ padding: 8 }}><Text style={{ color: t.text, fontWeight: '600' }}>{it.title}</Text>{!!it.subtitle && <Text style={{ color: t.mutedText, fontSize: 12 }}>{it.subtitle}</Text>}</View>
            </Pressable>
          ))}
        </View>
      );
    }
    case 'list':
      return (
        <View style={[box, { height: undefined }]}>
          {!!p.heading && <Text style={{ fontWeight: '700', fontSize: 16, color: t.text, marginBottom: 6 }}>{p.heading}</Text>}
          {(p.items ?? []).map((it: any, k: number) => (
            <Pressable key={k} onPress={act(ctx, it.actionType, it.actionValue, it.title)} style={s.row}>
              {!!it.image && <Img uri={it.image} style={{ width: 44, height: 44, borderRadius: t.radius / 2 }} />}
              <View style={{ flex: 1 }}><Text style={{ color: t.text }}>{it.title}</Text>{!!it.subtitle && <Text style={{ color: t.mutedText, fontSize: 12 }}>{it.subtitle}</Text>}</View>
            </Pressable>
          ))}
        </View>
      );
    case 'spacer': return <View style={{ height: p.height ?? 16 }} />;
    case 'divider': return <View style={{ height: 1, backgroundColor: '#0002', marginVertical: st.margin ?? 8 }} />;
    default: return null; // unknown widget type from a newer CMS: skip instead of crashing
  }
}

/**
 * `animations` is the site-wide setting (null when the Animations feature is off). Sections then play their entrance
 * the first time they scroll into view. Phones set to "reduce motion" get a plain, static screen.
 */
export function ScreenView({ widgets, ctx, background, animations = null }: { widgets: PublicWidget[]; ctx: Ctx; background?: string | null; animations?: AnimationSettings | null }) {
  const reduce = useReduceMotion();
  const viewH = useWindowDimensions().height;
  const scrollY = useRef(new Animated.Value(0)).current;
  const [bottom, setBottom] = useState(viewH);
  const on = !!animations && !reduce;
  const onScroll = Animated.event([{ nativeEvent: { contentOffset: { y: scrollY } } }], {
    useNativeDriver: true,
    listener: (e: any) => { const b = e.nativeEvent.contentOffset.y + viewH; setBottom((prev) => (b > prev + 12 ? b : prev)); },
  });
  return (
    <Animated.ScrollView
      keyboardShouldPersistTaps="handled" onScroll={on ? onScroll : undefined} scrollEventThrottle={16}
      style={{ backgroundColor: background || ctx.theme.background }} contentContainerStyle={{ padding: ctx.theme.spacing, gap: ctx.theme.spacing }}
    >
      {widgets.filter((w) => isVisibleAt(w.responsive, ctx.bp)).map((w) => {
        const node = <Widget key={w.id} w={w} ctx={{ ...ctx, wid: w.id }} />;
        return on ? (
          <AnimatedItem key={w.id} r={resolveAnimation(w.style?.animation, animations!, w.type)} scrollY={scrollY} viewH={viewH} bottom={bottom}>{node}</AnimatedItem>
        ) : node;
      })}
    </Animated.ScrollView>
  );
}
export const useWidth = () => useWindowDimensions().width;

const s = StyleSheet.create({
  onImgTitle: { color: '#fff', fontSize: 18, fontWeight: '700' },
  onImg: { color: '#fff' },
  bannerTitle: { fontSize: 22, fontWeight: '700' },
  dots: { position: 'absolute', bottom: 6, width: '100%', flexDirection: 'row', justifyContent: 'center', gap: 5 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#0003' },
});
