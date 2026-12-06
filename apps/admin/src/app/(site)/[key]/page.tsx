import type { Metadata } from 'next';
import { notFound, redirect } from 'next/navigation';
import ScreenView from '@/components/ScreenView';
import { getConfig, getScreen } from '@/lib/site';

export const revalidate = 15;

export async function generateMetadata({ params }: { params: { key: string } }): Promise<Metadata> {
  const [config, screen] = await Promise.all([getConfig(), getScreen(params.key)]);
  return { title: screen ? `${screen.title} · ${config.site.siteName}` : config.site.siteName };
}

export default async function ScreenPage({ params }: { params: { key: string } }) {
  const config = await getConfig();
  if (params.key === config.site.homeScreenKey) redirect('/'); // one canonical URL for home
  const screen = await getScreen(params.key);
  if (!screen) notFound();
  return <ScreenView screen={screen} theme={config.theme} homeKey={config.site.homeScreenKey} track={config.features.analytics} animations={config.features.animations ? config.animations : null} />;
}
