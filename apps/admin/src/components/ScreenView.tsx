import { PublicScreen, Theme } from '@cms/shared';
import WidgetPreview from './WidgetPreview';
import Tracker from './site/Tracker';

/** Server-rendered public screen. `track` is off for private draft previews. */
export default function ScreenView({ screen, theme, homeKey, track = true }: { screen: PublicScreen; theme: Theme; homeKey: string; track?: boolean }) {
  return (
    <div className="flex flex-col" style={{ gap: theme.spacing, background: screen.background || undefined }}>
      {track && <Tracker screenKey={screen.key} />}
      {screen.widgets.map((w) => (
        <div key={w.id} data-wid={w.id}><WidgetPreview w={w} theme={theme} bp="auto" site homeKey={homeKey} /></div>
      ))}
    </div>
  );
}
