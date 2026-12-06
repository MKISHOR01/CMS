'use client';
import { useEffect } from 'react';

const API = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';

function send(body: Record<string, unknown>) {
  try {
    fetch(`${API}/public/events`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ platform: 'web', ...body }), keepalive: true }).catch(() => undefined);
  } catch { /* analytics must never break the page */ }
}

/**
 * One page view on load, and a click event for every tracked link (anchors rendered by the widgets carry data-track).
 * The label is the visible text or image description, so no per-widget setup is needed. Honors Do Not Track.
 */
export default function Tracker({ screenKey }: { screenKey: string }) {
  useEffect(() => {
    if (navigator.doNotTrack === '1') return;
    send({ type: 'view', screenKey });
    const onClick = (e: MouseEvent) => {
      const a = (e.target as HTMLElement).closest?.('a[data-track]') as HTMLElement | null;
      if (!a) return;
      const label = (a.innerText || a.querySelector('img')?.getAttribute('alt') || a.getAttribute('href') || '').replace(/\s+/g, ' ').trim().slice(0, 80);
      const widgetId = (a.closest('[data-wid]') as HTMLElement | null)?.dataset.wid;
      send({ type: 'click', screenKey, label, ...(widgetId && /^[a-z0-9]+$/i.test(widgetId) ? { widgetId } : {}) });
    };
    document.addEventListener('click', onClick);
    return () => document.removeEventListener('click', onClick);
  }, [screenKey]);
  return null;
}
