'use client';
import { useRouter } from 'next/navigation';
import { LANGUAGE_NAMES } from '@cms/shared';

/** Remembers the choice in a cookie so the server can render the right language (no flash, works without scripts after the first pick). */
export default function LanguageSwitcher({ languages, current, color }: { languages: string[]; current: string; color?: string }) {
  const router = useRouter();
  if (languages.length < 2) return null;
  return (
    <select
      aria-label="Language" value={current} style={{ background: 'transparent', color, border: '1px solid #0003', borderRadius: 8, padding: '4px 8px', fontSize: 14 }}
      onChange={(e) => { document.cookie = `lang=${e.target.value}; path=/; max-age=31536000; SameSite=Lax`; router.refresh(); }}
    >
      {languages.map((l) => <option key={l} value={l}>{LANGUAGE_NAMES[l] ?? l}</option>)}
    </select>
  );
}
