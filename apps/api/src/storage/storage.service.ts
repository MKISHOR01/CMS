import { Global, Injectable, Module } from '@nestjs/common';
import { mkdirSync } from 'fs';
import { readFile, unlink, writeFile } from 'fs/promises';
import { join } from 'path';

export const UPLOAD_DIR = process.env.UPLOAD_DIR ?? join(process.cwd(), 'uploads');
export const CACHE_DIR = join(UPLOAD_DIR, '.cache');

export interface StorageDriver {
  put(name: string, data: Buffer, mime: string): Promise<void>;
  get(name: string): Promise<Buffer | null>;
  remove(name: string): Promise<void>;
  /** Public URL browsers and apps use. */
  url(name: string): string;
  /** true when /img/:file can resize it (the file is reachable through get()) */
  readonly kind: 'local' | 's3';
}

class LocalDriver implements StorageDriver {
  readonly kind = 'local' as const;
  constructor() { mkdirSync(UPLOAD_DIR, { recursive: true }); mkdirSync(CACHE_DIR, { recursive: true }); }
  put(name: string, data: Buffer) { return writeFile(join(UPLOAD_DIR, name), data); }
  async get(name: string) { try { return await readFile(join(UPLOAD_DIR, name)); } catch { return null; } }
  async remove(name: string) { await unlink(join(UPLOAD_DIR, name)).catch(() => undefined); }
  url(name: string) { return `${process.env.PUBLIC_BASE_URL ?? ''}/uploads/${name}`; }
}

/** S3 and S3-compatible stores (Cloudflare R2, MinIO, DigitalOcean Spaces). Set S3_PUBLIC_URL to a CDN domain for fast delivery. */
class S3Driver implements StorageDriver {
  readonly kind = 's3' as const;
  private client: any; private sdk: any;
  private bucket = process.env.S3_BUCKET!;
  private prefix = (process.env.S3_PREFIX ?? 'uploads/').replace(/^\/+/, '');
  constructor() {
    if (!this.bucket) throw new Error('STORAGE_DRIVER=s3 needs S3_BUCKET');
    // loaded lazily so the local setup never needs the AWS SDK at runtime
    // eslint-disable-next-line @typescript-eslint/no-var-requires
    this.sdk = require('@aws-sdk/client-s3');
    this.client = new this.sdk.S3Client({
      region: process.env.S3_REGION ?? 'auto', endpoint: process.env.S3_ENDPOINT || undefined, forcePathStyle: process.env.S3_FORCE_PATH_STYLE === 'true',
      credentials: process.env.S3_ACCESS_KEY_ID ? { accessKeyId: process.env.S3_ACCESS_KEY_ID, secretAccessKey: process.env.S3_SECRET_ACCESS_KEY! } : undefined,
    });
    mkdirSync(CACHE_DIR, { recursive: true });
  }
  async put(name: string, data: Buffer, mime: string) {
    await this.client.send(new this.sdk.PutObjectCommand({ Bucket: this.bucket, Key: this.prefix + name, Body: data, ContentType: mime, CacheControl: 'public, max-age=31536000, immutable' }));
  }
  async get(name: string) {
    try {
      const r = await this.client.send(new this.sdk.GetObjectCommand({ Bucket: this.bucket, Key: this.prefix + name }));
      return Buffer.from(await r.Body.transformToByteArray());
    } catch { return null; }
  }
  async remove(name: string) { await this.client.send(new this.sdk.DeleteObjectCommand({ Bucket: this.bucket, Key: this.prefix + name })).catch(() => undefined); }
  url(name: string) { return `${(process.env.S3_PUBLIC_URL ?? '').replace(/\/$/, '')}/${this.prefix}${name}`; }
}

@Injectable()
export class StorageService {
  readonly driver: StorageDriver = process.env.STORAGE_DRIVER === 's3' ? new S3Driver() : new LocalDriver();
}

@Global()
@Module({ providers: [StorageService], exports: [StorageService] })
export class StorageModule {}
