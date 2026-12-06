import { createCipheriv, createDecipheriv, createHash, randomBytes } from 'crypto';

export const sha256 = (s: string) => createHash('sha256').update(s).digest('hex');
export const randomToken = (bytes = 32) => randomBytes(bytes).toString('hex');

// Set APP_ENCRYPTION_KEY to keep stored secrets readable if you ever rotate JWT_REFRESH_SECRET.
const key = () => createHash('sha256').update(`totp:${process.env.APP_ENCRYPTION_KEY ?? process.env.JWT_REFRESH_SECRET ?? 'dev'}`).digest();

/** AES-256-GCM for secrets stored in the database (2FA seeds, SMTP and storage keys). Output: iv.tag.cipher (base64). */
export function encrypt(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), enc].map((b) => b.toString('base64')).join('.');
}

export function decrypt(blob: string): string {
  const [iv, tag, enc] = blob.split('.').map((x) => Buffer.from(x, 'base64'));
  const d = createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(enc), d.final()]).toString('utf8');
}
