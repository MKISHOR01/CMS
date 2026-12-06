import { lookup } from 'dns/promises';
import { isIP } from 'net';

function privateV4(ip: string) {
  const [a, b] = ip.split('.').map(Number);
  return a === 10 || a === 127 || a === 0 || (a === 169 && b === 254) || (a === 172 && b >= 16 && b <= 31) || (a === 192 && b === 168) || (a === 100 && b >= 64 && b <= 127);
}
export function isPrivateAddress(ip: string): boolean {
  if (isIP(ip) === 4) return privateV4(ip);
  const v = ip.toLowerCase();
  if (v === '::1' || v === '::' || v.startsWith('fe80') || v.startsWith('fc') || v.startsWith('fd')) return true;
  const mapped = v.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  return mapped ? privateV4(mapped[1]) : false;
}

/**
 * Outgoing requests to admin-supplied URLs (data sources, webhooks) must not reach internal services.
 * In production private/loopback/link-local addresses are refused. Elsewhere (development) they are allowed,
 * or set ALLOW_PRIVATE_URLS=true/false to force. Note: a DNS answer can change between this check and the request.
 */
export async function assertSafeUrl(raw: string): Promise<URL> {
  let u: URL;
  try { u = new URL(raw); } catch { throw new Error('Invalid URL'); }
  if (u.protocol !== 'https:' && u.protocol !== 'http:') throw new Error('Only http(s) URLs are allowed');
  const flag = process.env.ALLOW_PRIVATE_URLS;
  const allowPrivate = flag ? flag === 'true' : process.env.NODE_ENV !== 'production';
  if (allowPrivate) return u;
  const host = u.hostname.replace(/^\[|\]$/g, '');
  const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true });
  if (addrs.some((a) => isPrivateAddress(a.address))) throw new Error('That address is not allowed');
  return u;
}

/** fetch() that re-checks every redirect target against assertSafeUrl (max 3 hops). */
export async function safeFetch(raw: string, init: RequestInit = {}): Promise<Response> {
  let url = (await assertSafeUrl(raw)).toString();
  for (let hop = 0; hop <= 3; hop++) {
    const res = await fetch(url, { ...init, redirect: 'manual' });
    const next = res.headers.get('location');
    if (res.status >= 300 && res.status < 400 && next) { url = (await assertSafeUrl(new URL(next, url).toString())).toString(); continue; }
    return res;
  }
  throw new Error('Too many redirects');
}
