import { Injectable } from '@nestjs/common';
import { LogsService } from '../logs/logs.service';
import { PrismaService } from '../prisma/prisma.service';
import { IntegrationsService } from '../integrations/integrations.service';

const EXPO_TOKEN = /^Expo(nent)?PushToken\[[\w-]{10,60}\]$/;
export const isExpoToken = (t: string) => EXPO_TOKEN.test(t);

@Injectable()
export class PushService {
  constructor(private prisma: PrismaService, private logs: LogsService, private integrations: IntegrationsService) {}

  async register(token: string, platform: string, lang?: string) {
    await this.prisma.deviceToken.upsert({
      where: { token }, update: { platform, lang: lang ?? null, lastSeenAt: new Date() }, create: { token, platform, lang: lang ?? null },
    });
  }
  unregister(token: string) { return this.prisma.deviceToken.deleteMany({ where: { token } }); }

  async stats() {
    const [total, byPlatform, byLang, history] = await Promise.all([
      this.prisma.deviceToken.count(),
      this.prisma.deviceToken.groupBy({ by: ['platform'], _count: { _all: true } }),
      this.prisma.deviceToken.groupBy({ by: ['lang'], _count: { _all: true } }),
      this.prisma.pushMessage.findMany({ orderBy: { createdAt: 'desc' }, take: 30 }),
    ]);
    return {
      devices: total,
      platforms: byPlatform.map((g) => ({ platform: g.platform, count: g._count._all })),
      languages: byLang.map((g) => ({ lang: g.lang ?? '(unknown)', count: g._count._all })),
      history,
    };
  }

  /**
   * Sends through Expo's push service in chunks of 100. Tokens Expo reports as DeviceNotRegistered are deleted,
   * so uninstalled apps stop receiving (and costing) messages.
   */
  async send(m: { title: string; body: string; screenKey?: string; lang?: string }, by: string) {
    const devices = await this.prisma.deviceToken.findMany({ where: m.lang ? { lang: m.lang } : {} });
    const url = process.env.EXPO_PUSH_URL ?? 'https://exp.host/--/api/v2/push/send';
    const expoToken = (await this.integrations.resolved('push')).values.expoAccessToken as string | undefined;
    let failed = 0, sent = 0;
    for (let i = 0; i < devices.length; i += 100) {
      const chunk = devices.slice(i, i + 100);
      try {
        const res = await fetch(url, {
          method: 'POST', signal: AbortSignal.timeout(15000),
          headers: { 'content-type': 'application/json', accept: 'application/json', ...(expoToken ? { authorization: `Bearer ${expoToken}` } : {}) },
          body: JSON.stringify(chunk.map((d) => ({ to: d.token, title: m.title, body: m.body, sound: 'default', data: m.screenKey ? { screenKey: m.screenKey } : {} }))),
        });
        const json: any = await res.json().catch(() => ({}));
        const tickets: any[] = Array.isArray(json.data) ? json.data : [];
        const dead: string[] = [];
        chunk.forEach((d, k) => {
          const t = tickets[k];
          if (t?.status === 'ok') sent++;
          else { failed++; if (t?.details?.error === 'DeviceNotRegistered') dead.push(d.token); }
        });
        if (!res.ok && !tickets.length) failed += chunk.length;
        if (dead.length) await this.prisma.deviceToken.deleteMany({ where: { token: { in: dead } } });
      } catch (e) {
        failed += chunk.length;
        await this.logs.write({ level: 'warn', type: 'system', action: 'push.failed', message: `Push batch failed: ${(e as Error).message}` });
      }
    }
    const rec = await this.prisma.pushMessage.create({ data: { title: m.title, body: m.body, screenKey: m.screenKey ?? null, lang: m.lang ?? null, sentBy: by, recipients: sent, failed } });
    return { id: rec.id, devices: devices.length, sent, failed };
  }
}
