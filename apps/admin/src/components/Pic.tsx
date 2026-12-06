import { ImgHTMLAttributes } from 'react';

const API_URL = process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:4000/api/v1';
const API_ORIGIN = API_URL.replace(/\/api\/v1\/?$/, '');
const WIDTHS = [320, 640, 960, 1280, 1920];
const UPLOAD_RE = /\/uploads\/([0-9a-f-]{36}\.(?:png|jpe?g|webp))$/i;

/** Uploaded images are served resized and as WebP through the API's /img endpoint. Other URLs are left alone. */
export function responsiveSrc(src?: string | null) {
  if (!src || !src.startsWith(API_ORIGIN)) return null;
  const m = src.match(UPLOAD_RE);
  if (!m) return null;
  const at = (w: number) => `${API_URL}/img/${m[1]}?w=${w}`;
  return { src: at(960), srcSet: WIDTHS.map((w) => `${at(w)} ${w}w`).join(', ') };
}

type Props = ImgHTMLAttributes<HTMLImageElement> & { eager?: boolean };

/** Drop-in <img>: responsive WebP for uploads, lazy loading unless `eager` (images at the top of the page). */
export default function Pic({ src, eager, sizes, alt = '', ...rest }: Props) {
  const r = responsiveSrc(typeof src === 'string' ? src : null);
  // eslint-disable-next-line @next/next/no-img-element
  return <img src={r?.src ?? src} srcSet={r?.srcSet} sizes={r ? sizes ?? '(max-width: 768px) 100vw, 50vw' : undefined} loading={eager ? 'eager' : 'lazy'} decoding="async" alt={alt} {...rest} />;
}
