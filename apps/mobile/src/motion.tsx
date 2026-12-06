import React, { ReactNode, createContext, useContext, useEffect, useRef, useState } from 'react';
import { AccessibilityInfo, Animated, Easing, Pressable, StyleProp, StyleSheet, Text, TextStyle, ViewStyle } from 'react-native';
import { ResolvedAnimation, formatCount, parseCount } from '@cms/shared';

/** True when the phone is set to "reduce motion". Every animation here is skipped then. */
export function useReduceMotion(): boolean {
  const [reduce, setReduce] = useState(false);
  useEffect(() => {
    let alive = true;
    AccessibilityInfo.isReduceMotionEnabled().then((v) => alive && setReduce(v)).catch(() => undefined);
    const sub = AccessibilityInfo.addEventListener('reduceMotionChanged', setReduce);
    return () => { alive = false; sub.remove(); };
  }, []);
  return reduce;
}

const easingFor = (name: ResolvedAnimation['easing'], entrance: string) => {
  if (entrance === 'bounce') return Easing.bounce;
  switch (name) {
    case 'linear': return Easing.linear;
    case 'ease': return Easing.ease;
    case 'easeInOut': return Easing.inOut(Easing.cubic);
    case 'spring': return Easing.out(Easing.back(1.5));
    default: return Easing.bezier(0.16, 1, 0.3, 1);
  }
};

/** What a section's children can ask about their place on screen (set by AnimatedItem). */
export interface ItemState { visible: boolean; y: number | null; scrollY: Animated.Value; viewH: number; r: ResolvedAnimation }
const ItemCtx = createContext<ItemState | null>(null);
export const useItem = () => useContext(ItemCtx);

/**
 * One section: plays its entrance the first time it scrolls into view, optionally loops an attention effect,
 * and exposes its state to children (parallax, count-up, typewriter). Native driver, so it stays smooth.
 */
export function AnimatedItem({ r, scrollY, viewH, bottom, children }: { r: ResolvedAnimation; scrollY: Animated.Value; viewH: number; bottom: number; children: ReactNode }) {
  const [y, setY] = useState<number | null>(null);
  const p = useRef(new Animated.Value(r.entrance === 'none' ? 1 : 0)).current;
  const started = useRef(false);
  const visible = y !== null && y < bottom - 24;

  useEffect(() => {
    if (r.entrance === 'none' || started.current || !visible) return;
    started.current = true;
    Animated.timing(p, { toValue: 1, duration: r.durationMs, delay: r.delayMs, easing: easingFor(r.easing, r.entrance), useNativeDriver: true }).start();
  }, [visible, r, p]);

  const loop = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    if (r.loop === 'none') return;
    const a = Animated.loop(Animated.sequence([
      Animated.timing(loop, { toValue: 1, duration: 950, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
      Animated.timing(loop, { toValue: 0, duration: 950, easing: Easing.inOut(Easing.sin), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [r.loop, loop]);

  const d = r.distance;
  const lerp = (from: number | string, to: number | string) => p.interpolate({ inputRange: [0, 1], outputRange: [from, to] as any });
  let transform: any[] = [];
  switch (r.entrance) {
    case 'slideUp': case 'bounce': transform = [{ translateY: lerp(d, 0) }]; break;
    case 'slideDown': transform = [{ translateY: lerp(-d, 0) }]; break;
    case 'slideLeft': transform = [{ translateX: lerp(-d, 0) }]; break;
    case 'slideRight': transform = [{ translateX: lerp(d, 0) }]; break;
    case 'zoomIn': transform = [{ scale: lerp(0.82, 1) }]; break;
    case 'zoomOut': transform = [{ scale: lerp(1.18, 1) }]; break;
    case 'rotate': transform = [{ rotate: lerp('-9deg', '0deg') }, { scale: lerp(0.92, 1) }]; break;
    case 'flip': transform = [{ perspective: 900 }, { rotateX: lerp('70deg', '0deg') }]; break;
    default: break; // fade and blur: opacity only
  }

  const loopStyle: any = (() => {
    const at = (inp: number[], out: (number | string)[]) => loop.interpolate({ inputRange: inp, outputRange: out as any });
    switch (r.loop) {
      case 'pulse': return { transform: [{ scale: at([0, 1], [1, 1.04]) }] };
      case 'float': return { transform: [{ translateY: at([0, 1], [0, -8]) }] };
      case 'shake': return { transform: [{ translateX: at([0, 0.25, 0.5, 0.75, 1], [0, -5, 0, 5, 0]) }] };
      case 'wiggle': return { transform: [{ rotate: at([0, 0.25, 0.75, 1], ['0deg', '-2.5deg', '2.5deg', '0deg']) }] };
      case 'glow': return { opacity: at([0, 1], [1, 0.72]) };
      default: return undefined;
    }
  })();

  return (
    <Animated.View onLayout={(e) => setY(e.nativeEvent.layout.y)} style={{ opacity: p, transform }}>
      <Animated.View style={loopStyle}>
        <ItemCtx.Provider value={{ visible, y, scrollY, viewH, r }}>{children}</ItemCtx.Provider>
      </Animated.View>
    </Animated.View>
  );
}

/** Image that drifts slower than the page. Falls back to a plain image when the section has no parallax. */
export function Parallax({ children }: { children: ReactNode }) {
  const it = useItem();
  if (!it || it.r.parallax <= 0 || it.y === null) return <>{children}</>;
  const s = it.r.parallax * 0.7;
  const translateY = it.scrollY.interpolate({ inputRange: [it.y - it.viewH, it.y + it.viewH], outputRange: [s, -s], extrapolate: 'clamp' });
  return <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ translateY }, { scale: 1.18 }] }]}>{children}</Animated.View>;
}

/** Pressable that shrinks slightly while pressed. `feedback=false` gives a plain Pressable. */
export function Tap({ onPress, style, feedback, children }: { onPress: () => void; style?: StyleProp<ViewStyle>; feedback: boolean; children: ReactNode }) {
  const scale = useRef(new Animated.Value(1)).current;
  const to = (v: number) => Animated.spring(scale, { toValue: v, useNativeDriver: true, speed: 40, bounciness: 6 }).start();
  return (
    <Pressable onPress={onPress} onPressIn={feedback ? () => to(0.95) : undefined} onPressOut={feedback ? () => to(1) : undefined} style={{ alignSelf: 'flex-start' }}>
      <Animated.View style={[style, feedback ? { transform: [{ scale }] } : undefined]}>{children}</Animated.View>
    </Pressable>
  );
}

/** "10k+" counts up from zero when the section appears. */
export function CountText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const it = useItem();
  const parts = parseCount(text);
  const [shown, setShown] = useState(parts ? formatCount(0, parts) : text);
  useEffect(() => {
    if (!it?.visible || !parts) { if (!parts) setShown(text); return; }
    const v = new Animated.Value(0);
    const id = v.addListener(({ value }) => setShown(formatCount(parts.value * value, parts)));
    Animated.timing(v, { toValue: 1, duration: 1400, easing: Easing.out(Easing.cubic), useNativeDriver: false }).start(() => setShown(text));
    return () => v.removeListener(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [it?.visible, text]);
  return <Text style={style} accessibilityLabel={text}>{shown}</Text>;
}

/** Types the text out when the section appears. Screen readers get the full text immediately. */
export function TypeText({ text, style }: { text: string; style?: StyleProp<TextStyle> }) {
  const it = useItem();
  const [n, setN] = useState(0);
  useEffect(() => {
    if (!it?.visible) return;
    setN(0);
    const id = setInterval(() => setN((x) => { if (x >= text.length) { clearInterval(id); return x; } return x + 1; }), 38);
    return () => clearInterval(id);
  }, [it?.visible, text]);
  return <Text style={style} accessibilityLabel={text}>{it?.visible ? text.slice(0, n) : ''}</Text>;
}

/** Fades or slides the whole screen when the visitor switches pages. */
export function PageTransition({ k, type, children }: { k: string; type: 'none' | 'fade' | 'slideUp'; children: ReactNode }) {
  const v = useRef(new Animated.Value(type === 'none' ? 1 : 0)).current;
  useEffect(() => {
    if (type === 'none') { v.setValue(1); return; }
    v.setValue(0);
    Animated.timing(v, { toValue: 1, duration: 380, easing: Easing.out(Easing.cubic), useNativeDriver: true }).start();
  }, [k, type, v]);
  const translateY = type === 'slideUp' ? v.interpolate({ inputRange: [0, 1], outputRange: [16, 0] }) : 0;
  return <Animated.View style={{ flex: 1, opacity: v, transform: [{ translateY }] }}>{children}</Animated.View>;
}
