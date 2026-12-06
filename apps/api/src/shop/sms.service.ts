import { Injectable } from '@nestjs/common';
import { LogsService } from '../logs/logs.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { safeFetch } from '../common/safe-url';

/** JSON-string-safe version of a value, for filling a JSON body template. */
const jsonEscape = (s: string) => JSON.stringify(s).slice(1, -1);

/**
 * Sends text messages through any HTTP SMS gateway configured in Features & keys (URL, auth header, body template).
 * With no gateway set, nothing is sent: in development the message is written to the logs so login can be tried.
 */
@Injectable()
export class SmsService {
  constructor(private integrations: IntegrationsService, private logs: LogsService) {}

  async configured() { return !!(await this.integrations.resolved('sms')).values.url; }

  async send(phone: string, message: string): Promise<{ ok: boolean; reason?: string }> {
    const { values: v } = await this.integrations.resolved('sms');
    if (!v.url) {
      const dev = process.env.NODE_ENV !== 'production';
      await this.logs.write({ level: dev ? 'info' : 'warn', type: 'system', action: 'sms.not_sent', message: `SMS gateway not configured. Message to ${phone} was not sent`, meta: dev ? { phone, message } : undefined });
      return { ok: dev, reason: dev ? undefined : 'not_configured' };
    }
    try {
      const body = String(v.bodyTemplate ?? '{"to":"{phone}","message":"{message}"}').replace(/\{phone\}/g, jsonEscape(phone)).replace(/\{message\}/g, jsonEscape(message));
      JSON.parse(body); // a broken template should fail loudly here, not at the provider
      const headers: Record<string, string> = { 'content-type': 'application/json' };
      if (v.authHeaderValue) headers[String(v.authHeaderName || 'Authorization')] = String(v.authHeaderValue);
      const res = await safeFetch(String(v.url), { method: 'POST', headers, body, signal: AbortSignal.timeout(8000) });
      if (!res.ok) { await this.logs.write({ level: 'warn', type: 'system', action: 'sms.failed', message: `SMS gateway answered ${res.status}` }); return { ok: false, reason: 'gateway_error' }; }
      return { ok: true };
    } catch (e) {
      await this.logs.write({ level: 'warn', type: 'system', action: 'sms.failed', message: `SMS failed: ${(e as Error).message}` });
      return { ok: false, reason: 'gateway_error' };
    }
  }
}
