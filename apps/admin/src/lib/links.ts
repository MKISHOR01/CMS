/** Only allow relative paths, http(s), mailto and tel. Blocks javascript: and data: URLs. */
export function safeUrl(u?: string | null): string | null {
  if (!u) return null;
  const v = u.trim();
  return /^(\/(?!\/)|https?:\/\/|mailto:|tel:|#)/i.test(v) ? v : null;
}

export function resolveHref(type: string | undefined, value: string | undefined, homeKey?: string): string | null {
  if (!type || type === 'none' || !value) return null;
  // "shop:restaurants?cuisine=Pizza" and "shop:restaurant/<slug>" point at the storefront pages (same text the mobile app uses)
  if (type === 'navigate' && value.startsWith('shop:')) {
    const m = value.slice(5).match(/^(restaurants|restaurant|cart|orders|account|search)((?:\/[\w-]+)?(?:\?[\w%=&.+-]*)?)$/);
    return m ? `/${m[1]}${m[2]}` : null;
  }
  if (type === 'navigate') return value === homeKey ? '/' : `/${encodeURIComponent(value)}`;
  return safeUrl(value);
}

/** Turn a YouTube / Vimeo link into an embeddable URL; null for other links. */
export function videoEmbed(url?: string): string | null {
  if (!url) return null;
  const yt = url.match(/(?:youtube\.com\/(?:watch\?v=|embed\/|shorts\/)|youtu\.be\/)([\w-]{11})/);
  if (yt) return `https://www.youtube.com/embed/${yt[1]}`;
  const vm = url.match(/vimeo\.com\/(?:video\/)?(\d+)/);
  if (vm) return `https://player.vimeo.com/video/${vm[1]}`;
  return null;
}
