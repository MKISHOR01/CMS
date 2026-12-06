'use client';
import { EASING_CSS, PublicWidget, Theme, resolveAnimation, Breakpoint } from '@cms/shared';
import { useRuntime } from '@/lib/auth';
import Anim from './Anim';
import WidgetPreview from './WidgetPreview';

/**
 * A section in the editor preview with its animation applied. It stays still until the editor presses Play
 * (replayKey > 0), so editing is calm. Respects the site's Animations switch.
 */
export default function AnimatedPreview({ w, theme, bp, replayKey }: { w: PublicWidget; theme: Theme; bp: Breakpoint; replayKey?: number }) {
  const { animations, features } = useRuntime();
  if (!features.animations) return <WidgetPreview w={w} theme={theme} bp={bp} />;
  const r = resolveAnimation(w.style?.animation, animations, w.type);
  const played = (replayKey ?? 0) > 0; // typing and counting only run after Play, so editing stays calm
  const fx = { countUp: played && r.textEffect === 'countUp', typewriter: played && r.textEffect === 'typewriter', transition: r.transition, ms: r.durationMs, ease: EASING_CSS[r.easing] };
  return <Anim r={r} preview replayKey={replayKey} parallax={false}><WidgetPreview key={replayKey ?? 0} w={w} theme={theme} bp={bp} fx={fx} /></Anim>;
}
