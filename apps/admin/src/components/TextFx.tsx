'use client';
import { useEffect, useRef, useState } from 'react';
import { formatCount, parseCount } from '@cms/shared';
import { prefersReducedMotion, useInView } from '@/lib/useInView';

/** Counts a number up from zero when it scrolls into view ("10k+", "$1,250.50", "99%"). Text without a number is shown as is. */
export function CountUp({ text, duration = 1400, className }: { text: string; duration?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const parts = parseCount(text);
  const inView = useInView(ref, true, 0.3);
  const [shown, setShown] = useState(text);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!inView) return;
    setOn(true);
    if (!parts || prefersReducedMotion()) { setShown(text); return; }
    const start = performance.now();
    let raf = 0;
    const tick = (now: number) => {
      const t = Math.min(1, (now - start) / duration);
      const eased = 1 - Math.pow(1 - t, 3);
      setShown(formatCount(parts.value * eased, parts));
      if (t < 1) raf = requestAnimationFrame(tick); else setShown(text);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inView, text, duration]);
  return <span ref={ref} className={`cms-cu${on ? ' cms-on' : ''} ${className ?? ''}`} aria-label={text}><span aria-hidden="true">{shown}</span></span>;
}

/** Types the text out once it scrolls into view. The full text is always in the page for search engines and screen readers. */
export function Typewriter({ text, speed = 38, className }: { text: string; speed?: number; className?: string }) {
  const ref = useRef<HTMLSpanElement>(null);
  const inView = useInView(ref, true, 0.3);
  const [n, setN] = useState(text.length);
  const [on, setOn] = useState(false);
  useEffect(() => {
    if (!inView) return;
    setOn(true);
    if (prefersReducedMotion()) { setN(text.length); return; }
    setN(0);
    const id = setInterval(() => setN((x) => { if (x >= text.length) { clearInterval(id); return x; } return x + 1; }), speed);
    return () => clearInterval(id);
  }, [inView, text, speed]);
  const typing = on && n < text.length;
  return (
    <span ref={ref} className={`cms-tw${on ? ' cms-on' : ''}${typing ? ' cms-caret' : ''} ${className ?? ''}`}>
      <span className="sr-only" style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)' }}>{text}</span>
      <span aria-hidden="true">{on ? text.slice(0, n) : text}</span>
    </span>
  );
}
