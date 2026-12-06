import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { parseJson } from '../common/json';
import { MasterService } from '../master/master.service';
import { safeFetch } from '../common/safe-url';

const getPath = (obj: any, path?: string | null) =>
  !path ? obj : path.split('.').reduce((o, k) => (o == null ? o : o[k]), obj);

@Injectable()
export class DataSourcesService {
  private cache = new Map<string, { at: number; data: any[] }>();
  constructor(private prisma: PrismaService, private master: MasterService) {}

  invalidate(id: string) { this.cache.delete(id); }

  /** Returns the array of records. Failures resolve to [] so one bad API never breaks a screen. */
  async fetchItems(id: string, bypassCache = false): Promise<any[]> {
    const ds = await this.prisma.dataSource.findUnique({ where: { id } });
    if (!ds) return [];
    // internal source: master:<key> reads master data directly (always fresh, no HTTP, no cache)
    if (ds.url.startsWith('master:')) return this.master.rows(ds.url.slice(7));
    const hit = this.cache.get(id);
    if (!bypassCache && hit && Date.now() - hit.at < ds.ttlSeconds * 1000) return hit.data;
    try {
      const res = await safeFetch(ds.url, {
        method: ds.method, headers: parseJson(ds.headers, {}), signal: AbortSignal.timeout(5000),
      });
      const json = await res.json();
      const arr = getPath(json, ds.dataPath);
      const data = Array.isArray(arr) ? arr : [];
      this.cache.set(id, { at: Date.now(), data });
      return data;
    } catch {
      return hit?.data ?? [];
    }
  }
}
