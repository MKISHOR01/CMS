'use client';
import { useEffect } from 'react';
import { prefersReducedMotion } from '@/lib/useInView';

/**
 * Parallax: images inside any [data-px="<strength 1-100>"] section drift slower than the page.
 * One passive scroll listener for the whole page, work batched into animation frames, only on-screen sections touched.
 */
export default function ScrollFx() {
  useEffect(() => {
    if (prefersReducedMotion()) return;
    let raf = 0;
    const update = () => {
      raf = 0;
      const vh = window.innerHeight;
      document.querySelectorAll<HTMLElement>('[data-px]').forEach((sec) => {
        const rect = sec.getBoundingClientRect();
        if (rect.bottom < -100 || rect.top > vh + 100) return;
        const strength = Number(sec.dataset.px) || 0;
        const progress = (rect.top + rect.height / 2 - vh / 2) / vh;           // -1 (above) .. 1 (below)
        const offset = Math.max(-1, Math.min(1, progress)) * strength * -0.7;   // px
        sec.querySelectorAll<HTMLElement>('.cms-px').forEach((img) => img.style.setProperty('--py', `${offset.toFixed(1)}px`));
      });
    };
    const onScroll = () => { if (!raf) raf = requestAnimationFrame(update); };
    update();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => { window.removeEventListener('scroll', onScroll); window.removeEventListener('resize', onScroll); if (raf) cancelAnimationFrame(raf); };
  }, []);
  return null;
}
