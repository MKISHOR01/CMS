import { Injectable } from '@nestjs/common';
import { createHmac } from 'crypto';
import { FormFieldDef } from '@cms/shared';
import { LogsService } from '../logs/logs.service';
import { MailService } from '../mail/mail.service';
import { assertSafeUrl } from '../common/safe-url';
import { FeaturesService } from '../features/features.service';
import { IntegrationsService } from '../integrations/integrations.service';

export interface NotifyForm { id: string; key: string; name: string; notifyEmails?: string | null; webhookUrl?: string | null; webhookSecret?: string | null }
export interface NotifyResult { email: 'sent' | 'not_sent' | 'off'; webhook: { status: 'ok' | 'failed' | 'off'; code?: number; error?: string } }

@Injectable()
export class FormNotifier {
  constructor(private mail: MailService, private logs: LogsService, private features: FeaturesService, private integrations: IntegrationsService) {}

  /** Email and webhook after a submission. Never throws: a broken integration must not lose the submission. */
  async notify(form: NotifyForm, fields: FormFieldDef[], values: Record<string, unknown>, sample = false): Promise<NotifyResult> {
    const result: NotifyResult = { email: 'off', webhook: { status: 'off' } };
    if (!(await this.features.isOn('formNotifications'))) return result;
    const when = new Date();

    if (form.notifyEmails?.trim()) {
      const lines = fields.map((f) => `${f.label}: ${values[f.name] === true ? 'Yes' : values[f.name] === false ? 'No' : values[f.name] ?? ''}`);
      const admin = await this.integrations.url('adminUrl');
      const ok = await this.mail.send({
        to: form.notifyEmails.split(',').map((x) => x.trim()).filter(Boolean),
        subject: `${sample ? '[Test] ' : ''}New entry: ${form.name}`,
        text: `${sample ? 'This is a test message.\n\n' : ''}A new entry arrived on "${form.name}" (${when.toISOString()}).\n\n${lines.join('\n')}\n\nSee all entries: ${admin}/submissions/${form.id}`,
      });
      result.email = ok ? 'sent' : 'not_sent';
    }

    if (form.webhookUrl) {
      const body = JSON.stringify({ event: sample ? 'form.test' : 'form.submitted', form: { key: form.key, name: form.name }, submittedAt: when.toISOString(), values });
      const headers: Record<string, string> = { 'content-type': 'application/json', 'user-agent': 'cms-webhook/1.0', 'x-cms-event': sample ? 'form.test' : 'form.submitted' };
      if (form.webhookSecret) headers['x-cms-signature'] = `sha256=${createHmac('sha256', form.webhookSecret).update(body).digest('hex')}`;
      let last = '';
      for (let attempt = 0; attempt < 2; attempt++) { // one retry for a transient failure
        try {
          const url = await assertSafeUrl(form.webhookUrl);
          const res = await fetch(url, { method: 'POST', headers, body, signal: AbortSignal.timeout(5000), redirect: 'manual' });
          if (res.ok) { result.webhook = { status: 'ok', code: res.status }; break; }
          last = `HTTP ${res.status}`;
          result.webhook = { status: 'failed', code: res.status, error: last };
          if (res.status < 500) break; // the receiver rejected it; retrying will not help
        } catch (e) {
          last = (e as Error).message;
          result.webhook = { status: 'failed', error: last };
        }
        if (attempt === 0) await new Promise((r) => setTimeout(r, 1500));
      }
      if (result.webhook.status === 'failed') {
        await this.logs.write({ level: 'warn', type: 'system', action: 'form.webhook_failed', message: `Webhook for form "${form.name}" failed: ${last}` });
      }
    }
    return result;
  }
}
