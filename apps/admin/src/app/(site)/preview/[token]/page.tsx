import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import ScreenView from '@/components/ScreenView';
import { getConfig, getPreview } from '@/lib/site';

export const dynamic = 'force-dynamic';
export const metadata: Metadata = { title: 'Preview', robots: { index: false, follow: false } };

/** A private link to an unpublished draft. Not indexed, not cached, not counted in analytics. */
export default async function Preview({ params }: { params: { token: string } }) {
  const [config, screen] = await Promise.all([getConfig(), getPreview(params.token)]);
  if (!screen) notFound();
  return (
    <>
      <div role="status" style={{ background: '#fef3c7', color: '#92400e', padding: '8px 12px', borderRadius: 8, marginBottom: 12, fontSize: 14 }}>
        Preview of the unpublished draft. Visitors cannot see this yet.
      </div>
      <ScreenView screen={screen} theme={config.theme} homeKey={config.site.homeScreenKey} track={false} animations={config.features.animations ? config.animations : null} />
    </>
  );
}
