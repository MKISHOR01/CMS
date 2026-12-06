import { BadRequestException, Injectable } from '@nestjs/common';
import { lookup } from 'dns/promises';
import { isIP } from 'net';
import { INTEGRATIONS, IntegrationField, IntegrationKey } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { decrypt, encrypt } from '../common/crypto';
import { parseJson } from '../common/json';
import { assertSafeUrl, isPrivateAddress } from '../common/safe-url';

type Stored = Record<string, string | number | boolean | { enc: string }>;
export type Source = 'db' | 'env' | 'default' | 'none';
export interface Resolved { values: Record<string, any>; sources: Record<string, Source> }

const KEYS = Object.keys(INTEGRATIONS) as IntegrationKey[];
const settingKey = (k: IntegrationKey) => `integration:${k}`;

/**
 * Keys, servers and addresses edited by a super admin. Order of precedence for every field:
 * value saved here > server environment variable > built-in default.
 * Secrets are AES-GCM encrypted in the database and never returned by the API.
 */
@Injectable()
export class IntegrationsService {
  private cache = new Map<IntegrationKey, { at: number; stored: Stored }>();
  constructor(private prisma: PrismaService) {}

  private async stored(key: IntegrationKey): Promise<Stored> {
    const hit = this.cache.get(key);
    if (hit && Date.now() - hit.at < 5000) return hit.stored;
    const row = await this.prisma.setting.findUnique({ where: { key: settingKey(key) } });
    const stored = parseJson<Stored>(row?.value, {});
    this.cache.set(key, { at: Date.now(), stored });
    return stored;
  }
  invalidate(key?: IntegrationKey) { if (key) this.cache.delete(key); else this.cache.clear(); }

  /** Final values (secrets decrypted) for server-side use only. */
  async resolved(key: IntegrationKey): Promise<Resolved> {
    const stored = await this.stored(key);
    const values: Record<string, any> = {}, sources: Record<string, Source> = {};
    for (const f of INTEGRATIONS[key].fields) {
      const s = stored[f.name];
      let v: any, src: Source;
      if (s !== undefined && s !== '') { v = typeof s === 'object' ? decrypt(s.enc) : s; src = 'db'; }
      else if (f.env && process.env[f.env]) { v = process.env[f.env]; src = 'env'; }
      else if (f.default !== undefined) { v = f.default; src = 'default'; }
      else { v = undefined; src = 'none'; }
      if (v !== undefined) v = f.type === 'number' ? Number(v) : f.type === 'boolean' ? v === true || v === 'true' : String(v);
      values[f.name] = v; sources[f.name] = src;
    }
    return { values, sources };
  }

  /** One address with no trailing slash, e.g. url('webUrl'). */
  async url(name: 'webUrl' | 'adminUrl' | 'publicBaseUrl'): Promise<string> {
    return String((await this.resolved('urls')).values[name] ?? '').replace(/\/+$/, '');
  }

  /** What the dashboard may see: plain values for normal fields, only "is it set" for secrets. */
  async view(key: IntegrationKey) {
    const { values, sources } = await this.resolved(key);
    const info = INTEGRATIONS[key];
    return {
      key, label: info.label, description: info.description,
      fields: info.fields.map((f: IntegrationField) => ({
        name: f.name, label: f.label, type: f.type, secret: !!f.secret, options: f.options, help: f.help, placeholder: f.placeholder, env: f.env,
        source: sources[f.name],
        ...(f.secret ? { isSet: sources[f.name] === 'db' || sources[f.name] === 'env' } : { value: values[f.name] ?? '' }),
      })),
    };
  }

  /**
   * input[field]: undefined keeps the saved value, '' or null removes it (falls back to the environment/default),
   * anything else replaces it.
   */
  async set(key: IntegrationKey, input: Record<string, unknown>) {
    const info = INTEGRATIONS[key];
    const stored = { ...(await this.stored(key)) };
    for (const [name, v] of Object.entries(input ?? {})) {
      const f = info.fields.find((x) => x.name === name);
      if (!f) throw new BadRequestException(`Unknown field "${name}"`);
      if (v === undefined) continue;
      if (v === null || v === '') { delete stored[name]; continue; }
      stored[name] = this.coerce(f, v);
    }
    await this.validate(key, stored);
    await this.prisma.setting.upsert({ where: { key: settingKey(key) }, update: { value: JSON.stringify(stored) }, create: { key: settingKey(key), value: JSON.stringify(stored) } });
    this.invalidate(key);
  }

  private coerce(f: IntegrationField, v: unknown): string | number | boolean | { enc: string } {
    if (f.type === 'boolean') return v === true || v === 'true';
    if (f.type === 'number') {
      const n = Number(v);
      if (!Number.isFinite(n)) throw new BadRequestException(`${f.label} must be a number`);
      return n;
    }
    const s = String(v).trim();
    if (s.length > 500) throw new BadRequestException(`${f.label} is too long`);
    if (f.type === 'select' && !(f.options ?? []).includes(s)) throw new BadRequestException(`${f.label} must be one of ${(f.options ?? []).join(', ')}`);
    return f.secret ? { enc: encrypt(s) } : s;
  }

  private async validate(key: IntegrationKey, s: Stored) {
    const url = async (name: string, label: string, safe = false) => {
      const v = s[name];
      if (typeof v !== 'string') return;
      let u: URL;
      try { u = new URL(v); } catch { throw new BadRequestException(`${label} must be a full address like https://example.com`); }
      if (u.protocol !== 'http:' && u.protocol !== 'https:') throw new BadRequestException(`${label} must start with http:// or https://`);
      if (safe) { try { await assertSafeUrl(v); } catch (e) { throw new BadRequestException(`${label}: ${(e as Error).message}. Set ALLOW_PRIVATE_URLS=true on the server to use an internal address.`); } }
      s[name] = v.replace(/\/+$/, '');
    };
    if (key === 'urls') { await url('webUrl', 'Public website'); await url('adminUrl', 'Dashboard address'); await url('publicBaseUrl', 'API public address'); }
    if (key === 'storage') { await url('endpoint', 'Endpoint', true); await url('publicUrl', 'Public address of the files'); }
    if (key === 'email') {
      const host = s.host;
      if (typeof host === 'string') {
        if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/i.test(host)) throw new BadRequestException('SMTP server must be a host name like smtp.example.com');
        const flag = process.env.ALLOW_PRIVATE_URLS;
        if (!(flag ? flag === 'true' : process.env.NODE_ENV !== 'production')) {
          const addrs = isIP(host) ? [{ address: host }] : await lookup(host, { all: true }).catch(() => []);
          if (addrs.some((a) => isPrivateAddress(a.address))) throw new BadRequestException('That mail server address is not allowed. Set ALLOW_PRIVATE_URLS=true on the server to use an internal one.');
        }
      }
      const port = s.port;
      if (typeof port === 'number' && (port < 1 || port > 65535)) throw new BadRequestException('Port must be between 1 and 65535');
    }
  }

  allKeys() { return KEYS; }
}

import { Global, Module } from '@nestjs/common';
@Global()
@Module({ providers: [IntegrationsService], exports: [IntegrationsService] })
export class IntegrationsModule {}
