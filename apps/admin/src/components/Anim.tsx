'use client';
import { CSSProperties, ReactNode, useEffect, useRef, useState } from 'react';
import { EASING_CSS, ResolvedAnimation } from '@cms/shared';
import { useInView } from '@/lib/useInView';

const KEYFRAMES: Record<string, string> = {
  fade: 'cms-fade', slideUp: 'cms-slideUp', slideDown: 'cms-slideDown', slideLeft: 'cms-slideLeft', slideRight: 'cms-slideRight',
  zoomIn: 'cms-zoomIn', zoomOut: 'cms-zoomOut', flip: 'cms-flip', rotate: 'cms-rotate', bounce: 'cms-bounce', blur: 'cms-blur',
};

/**
 * Wraps one section with its entrance, stagger, hover and loop settings (see ResolvedAnimation).
 * The outer element runs the entrance; an inner element runs the loop, so the two never fight over `transform`.
 * `preview` + `replayKey`: used in the editor, it plays the entrance again whenever replayKey changes.
 */
export default function Anim({ r, children, preview, replayKey, parallax = true }: {
  r: ResolvedAnimation; children: ReactNode; preview?: boolean; replayKey?: number; parallax?: boolean;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const seen = useInView(ref, r.once);
  const [replayed, setReplayed] = useState(true);
  // editor preview stays still until Play is pressed (replayKey > 0)
  const animated = r.entrance !== 'none' && (!preview || (replayKey ?? 0) > 0);

  // editor: drop the "in" state for a frame so the CSS animation restarts
  useEffect(() => {
    if (!preview || !replayKey) return;
    setReplayed(false);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setReplayed(true)));
    return () => cancelAnimationFrame(id);
  }, [preview, replayKey]);

  const show = animated ? (preview ? replayed : seen) : true;
  const style = {
    '--a-d': `${r.durationMs}ms`, '--a-delay': `${r.delayMs}ms`, '--a-dist': `${r.distance}px`, '--a-ease': EASING_CSS[r.easing],
    '--a-stagger': `${r.staggerMs}ms`, '--a-kf': KEYFRAMES[r.entrance] ?? 'cms-fade',
  } as CSSProperties;
  const cls = [
    animated ? 'cms-anim' : '', animated && r.stagger ? 'cms-stagger-on' : '', show ? 'cms-in' : '',
    r.hover !== 'none' ? `cms-h-${r.hover}` : '',
  ].filter(Boolean).join(' ');

  return (
    <div ref={ref} className={cls} style={style} {...(parallax && r.parallax > 0 ? { 'data-px': r.parallax } : {})}>
      <div className={r.loop !== 'none' ? `cms-l-${r.loop}` : undefined}>{children}</div>
    </div>
  );
}
