import { Global, Injectable, Module } from '@nestjs/common';
import { mkdirSync } from 'fs';
import { readFile, unlink, writeFile } from 'fs/promises';
import { join } from 'path';
import { randomUUID } from 'crypto';
import { IntegrationsService } from '../integrations/integrations.service';

export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
export const CACHE_DIR = join(UPLOAD_DIR, '.cache');

export interface StorageDriver {
  put(name: string, data: Buffer, mime: string): Promise<void>;
  get(name: string): Promise<Buffer | null>;
  remove(name: string): Promise<void>;
  /** Public address browsers and apps use. */
  url(name: string): Promise<string>;
  readonly kind: 'local' | 's3';
}

class LocalDriver implements StorageDriver {
  readonly kind = 'local' as const;
  constructor(private base: () => Promise<string>) { mkdirSync(UPLOAD_DIR, { recursive: true }); mkdirSync(CACHE_DIR, { recursive: true }); }
  put(name: string, data: Buffer) { return writeFile(join(UPLOAD_DIR, name), data); }
  async get(name: string) { try { return await readFile(join(UPLOAD_DIR, name)); } catch { return null; } }
  async remove(name: string) { await unlink(join(UPLOAD_DIR, name)).catch(() => undefined); }
  async url(name: string) { return `${await this.base()}/uploads/${name}`; }
}

export interface S3Config { bucket: string; region: string; endpoint?: string; accessKeyId?: string; secretAccessKey?: string; publicUrl: string; prefix: string; forcePathStyle: boolean }

/** S3 and S3-compatible stores (Cloudflare R2, MinIO, DigitalOcean Spaces). */
class S3Driver implements StorageDriver {
  readonly kind = 's3' as const;
  private client: any; private sdk: any; private prefix: string;
  constructor(private cfg: S3Config) {
    // loaded lazily so the local setup never needs the AWS SDK at runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    this.sdk = require('@aws-sdk/client-s3');
    this.prefix = cfg.prefix.replace(/^\/+/, '');
    this.client = new this.sdk.S3Client({
      region: cfg.region || 'auto', endpoint: cfg.endpoint || undefined, forcePathStyle: cfg.forcePathStyle,
      credentials: cfg.accessKeyId ? { accessKeyId: cfg.accessKeyId, secretAccessKey: cfg.secretAccessKey ?? '' } : undefined,
    });
  }
  async put(name: string, data: Buffer, mime: string) {
    await this.client.send(new this.sdk.PutObjectCommand({ Bucket: this.cfg.bucket, Key: this.prefix + name, Body: data, ContentType: mime, CacheControl: 'public, max-age=31536000, immutable' }));
  }
  async get(name: string) {
    try {
      const r = await this.client.send(new this.sdk.GetObjectCommand({ Bucket: this.cfg.bucket, Key: this.prefix + name }));
      return Buffer.from(await r.Body.transformToByteArray());
    } catch { return null; }
  }
  async remove(name: string) { await this.client.send(new this.sdk.DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: this.prefix + name })).catch(() => undefined); }
  async url(name: string) { return `${this.cfg.publicUrl.replace(/\/$/, '')}/${this.prefix}${name}`; }
  /** Throws the provider's own error (wrong key, no such bucket...) so the test button can show it. */
  async put_get_remove_or_throw(name: string, data: Buffer) {
    await this.client.send(new this.sdk.PutObjectCommand({ Bucket: this.cfg.bucket, Key: this.prefix + name, Body: data, ContentType: 'text/plain' }));
    const r = await this.client.send(new this.sdk.GetObjectCommand({ Bucket: this.cfg.bucket, Key: this.prefix + name }));
    const back = Buffer.from(await r.Body.transformToByteArray());
    await this.client.send(new this.sdk.DeleteObjectCommand({ Bucket: this.cfg.bucket, Key: this.prefix + name }));
    return back.equals(data);
  }
}

/**
 * Local disk is always available for files that already live there. New uploads go where the
 * "Image storage" setting says. Each file records its own storage, so switching never breaks old images.
 */
@Injectable()
export class StorageService {
  readonly local: LocalDriver;
  private s3cache: { sig: string; driver: S3Driver } | null = null;
  constructor(private integrations: IntegrationsService) {
    this.local = new LocalDriver(() => this.integrations.url('publicBaseUrl'));
  }

  reset() { this.s3cache = null; this.integrations.invalidate('storage'); this.integrations.invalidate('urls'); }

  private async s3(): Promise<S3Driver> {
    const { values: v } = await this.integrations.resolved('storage');
    if (!v.bucket) throw new Error('Image storage is set to S3 but no bucket is configured');
    if (!v.publicUrl) throw new Error('Image storage is set to S3 but the public address of the files is empty');
    const cfg: S3Config = { bucket: v.bucket, region: v.region, endpoint: v.endpoint, accessKeyId: v.accessKeyId, secretAccessKey: v.secretAccessKey, publicUrl: v.publicUrl, prefix: v.prefix ?? 'uploads/', forcePathStyle: !!v.forcePathStyle };
    const sig = JSON.stringify(cfg);
    if (this.s3cache?.sig !== sig) this.s3cache = { sig, driver: new S3Driver(cfg) };
    return this.s3cache.driver;
  }

  /** Where NEW uploads go. */
  async current(): Promise<{ name: 'local' | 's3'; driver: StorageDriver }> {
    const { values } = await this.integrations.resolved('storage');
    return values.driver === 's3' ? { name: 's3', driver: await this.s3() } : { name: 'local', driver: this.local };
  }
  async byName(name: string): Promise<StorageDriver> { return name === 's3' ? this.s3() : this.local; }
  async urlFor(m: { filename: string; storage?: string | null }) { return (await this.byName(m.storage ?? 'local')).url(m.filename); }

  /** Reads a file wherever it lives: disk first, then S3 if it is configured. */
  async read(name: string): Promise<Buffer | null> {
    const l = await this.local.get(name);
    if (l) return l;
    try { return await (await this.s3()).get(name); } catch { return null; }
  }

  async test(): Promise<{ ok: boolean; driver: string; message: string }> {
    try {
      const { name, driver } = await this.current();
      const probe = `cms-test-${randomUUID()}.txt`;
      const data = Buffer.from('storage test');
      if (driver instanceof S3Driver) {
        if (!(await driver.put_get_remove_or_throw(probe, data))) return { ok: false, driver: name, message: 'The file read back was different from what was written' };
      } else {
        await driver.put(probe, data, 'text/plain');
        const back = await driver.get(probe);
        await driver.remove(probe);
        if (!back?.equals(data)) return { ok: false, driver: name, message: 'Could not read the test file back from disk' };
      }
      return { ok: true, driver: name, message: name === 's3' ? 'Wrote, read and deleted a test file in your bucket.' : 'Local disk works. New images are saved on this server.' };
    } catch (e) { return { ok: false, driver: 's3', message: `${(e as Error).name ?? 'Error'}: ${(e as Error).message}` }; }
  }
}

@Global()
@Module({ providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
