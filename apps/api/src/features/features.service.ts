import { BadRequestException, Injectable } from '@nestjs/common';
import { DEFAULT_FEATURES, FEATURE_KEYS, FeatureFlags, FeatureKey } from '@cms/shared';
import { PrismaService } from '../prisma/prisma.service';
import { parseJson } from '../common/json';

@Injectable()
export class FeaturesService {
  private cache: { at: number; flags: FeatureFlags } | null = null;
  constructor(private prisma: PrismaService) {}

  async flags(): Promise<FeatureFlags> {
    if (this.cache && Date.now() - this.cache.at < 3000) return this.cache.flags;
    const row = await this.prisma.setting.findUnique({ where: { key: 'features' } });
    let flags: FeatureFlags = { ...DEFAULT_FEATURES };
    if (row) {
      const stored = parseJson<Record<string, unknown>>(row.value, {});
      for (const k of FEATURE_KEYS) if (typeof stored[k] === 'boolean') flags[k] = stored[k] as boolean;
    } else {
      // before the first save here, honour the old "require approval" site setting
      const site = await this.prisma.setting.findUnique({ where: { key: 'site' } });
      if (parseJson<{ requireApproval?: boolean }>(site?.value, {}).requireApproval === true) flags = { ...flags, approvals: true };
    }
    this.cache = { at: Date.now(), flags };
    return flags;
  }

  async isOn(key: FeatureKey) { return (await this.flags())[key]; }

  async set(input: Record<string, unknown>) {
    const next = { ...(await this.flags()) };
    for (const [k, v] of Object.entries(input ?? {})) {
      if (!(FEATURE_KEYS as readonly string[]).includes(k)) throw new BadRequestException(`Unknown feature "${k}"`);
      if (typeof v !== 'boolean') throw new BadRequestException(`"${k}" must be true or false`);
      next[k as FeatureKey] = v;
    }
    await this.prisma.setting.upsert({ where: { key: 'features' }, update: { value: JSON.stringify(next) }, create: { key: 'features', value: JSON.stringify(next) } });
    this.cache = null;
    return next;
  }
}
