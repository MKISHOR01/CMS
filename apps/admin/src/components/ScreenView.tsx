import { AnimationSettings, EASING_CSS, PublicScreen, Theme, resolveAnimation } from '@cms/shared';
import Anim from './Anim';
import ScrollFx from './ScrollFx';
import Tracker from './site/Tracker';
import WidgetPreview from './WidgetPreview';

/**
 * Server-rendered public screen. `track` is off for private draft previews and when analytics is switched off.
 * `animations` is the site-wide setting; pass null when the Animations feature is off (sections then just appear).
 */
export default function ScreenView({ screen, theme, homeKey, track = true, animations = null }: {
  screen: PublicScreen; theme: Theme; homeKey: string; track?: boolean; animations?: AnimationSettings | null;
}) {
  return (
    <div className="flex flex-col" style={{ gap: theme.spacing, background: screen.background || undefined }}>
      {track && <Tracker screenKey={screen.key} />}
      {animations && <ScrollFx />}
      {screen.widgets.map((w) => {
        const inner = (
          <div data-wid={w.id}>
            <WidgetPreview
              w={w} theme={theme} bp="auto" site homeKey={homeKey}
              fx={animations ? (() => {
                const r = resolveAnimation(w.style?.animation, animations, w.type);
                return { countUp: r.textEffect === 'countUp', typewriter: r.textEffect === 'typewriter', transition: r.transition, ms: r.durationMs, ease: EASING_CSS[r.easing] };
              })() : undefined}
            />
          </div>
        );
        return animations
          ? <Anim key={w.id} r={resolveAnimation(w.style?.animation, animations, w.type)}>{inner}</Anim>
          : <div key={w.id}>{inner}</div>;
      })}
    </div>
  );
}
