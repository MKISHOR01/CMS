import type { Metadata } from 'next';
import ScreenView from '@/components/ScreenView';
import { getConfig, getScreen } from '@/lib/site';

export const revalidate = 15;

async function resolveHome() {
  const config = await getConfig();
  // configured home screen first, then the first screen in navigation
  const keys = [config.site.homeScreenKey, ...config.screens.map((s) => s.key)];
  for (const k of keys) {
    const screen = await getScreen(k);
    if (screen) return { config, screen };
  }
  return { config, screen: null };
}

export async function generateMetadata(): Promise<Metadata> {
  const { config, screen } = await resolveHome();
  return { title: screen ? `${screen.title} · ${config.site.siteName}` : config.site.siteName };
}

export default async function Home() {
  const { config, screen } = await resolveHome();
  if (!screen) return <p className="py-20 text-center" style={{ color: config.theme.mutedText }}>No home screen has been published yet.</p>;
  return <ScreenView screen={screen} theme={config.theme} homeKey={config.site.homeScreenKey} track={config.features.analytics} animations={config.features.animations ? config.animations : null} />;
}
