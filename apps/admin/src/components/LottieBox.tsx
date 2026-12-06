'use client';
import { useEffect, useRef, useState } from 'react';
import { safeUrl } from '@/lib/links';
import { prefersReducedMotion, useInView } from '@/lib/useInView';

/**
 * Lottie animation. Uses the "light" player, which does not run the JavaScript expressions some Lottie files can contain,
 * so a hostile file cannot execute code. Loaded on demand: pages without a Lottie section never download it.
 */
export default function LottieBox({ url, loop = true, autoplay = true, speed = 1, label, height }: {
  url?: string; loop?: boolean; autoplay?: boolean; speed?: number; label?: string; height?: number;
}) {
  const box = useRef<HTMLDivElement>(null);
  const inView = useInView(box, true, 0.1);
  const [error, setError] = useState(false);
  const src = safeUrl(url);

  useEffect(() => {
    if (!inView || !src || !/^https?:/i.test(src) || !box.current) return;
    let anim: any; let dead = false;
    import('lottie-web/build/player/lottie_light').then((mod: any) => {
      if (dead || !box.current) return;
      const lottie = mod.default ?? mod;
      const still = prefersReducedMotion();
      anim = lottie.loadAnimation({ container: box.current, renderer: 'svg', loop: !still && loop, autoplay: !still && autoplay, path: src });
      anim.setSpeed(Math.min(4, Math.max(0.1, speed || 1)));
      anim.addEventListener('data_failed', () => setError(true));
      if (still) anim.addEventListener('DOMLoaded', () => anim.goToAndStop(0, true));
    }).catch(() => setError(true));
    return () => { dead = true; try { anim?.destroy(); } catch { /* already gone */ } };
  }, [inView, src, loop, autoplay, speed]);

  if (!src) return <div style={{ padding: 16, background: '#e2e8f0', color: '#64748b', textAlign: 'center' }}>Add an animation address</div>;
  return (
    <>
      <div ref={box} role="img" aria-label={label || 'Animation'} style={{ width: '100%', height: height ?? 'auto', minHeight: 80 }} />
      {error && <p style={{ fontSize: 12, color: '#dc2626' }}>The animation could not be loaded.</p>}
    </>
  );
}
