import { Global, Injectable, Module } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { LogsService } from '../logs/logs.service';
import { IntegrationsService } from '../integrations/integrations.service';

export interface Mail { to: string | string[]; subject: string; text: string }

/**
 * Sends through the SMTP server saved in "Features & keys" (or the SMTP_* environment variables).
 * With no server configured nothing is sent: the message is written to the logs (outside production)
 * so password-reset and notification flows can be tried locally.
 */
@Injectable()
export class MailService {
  private cached: { sig: string; transport: Transporter; real: boolean; from: string } | null = null;
  constructor(private logs: LogsService, private integrations: IntegrationsService) {}

  /** Call after the email settings change. */
  reset() { this.cached = null; this.integrations.invalidate('email'); }

  private async current() {
    const { values: v } = await this.integrations.resolved('email');
    const sig = JSON.stringify([v.host, v.port, v.user, v.password, v.from]);
    if (this.cached?.sig === sig) return this.cached;
    const real = !!v.host;
    this.cached = {
      sig, real, from: v.from ?? 'CMS <no-reply@localhost>',
      transport: real
        ? createTransport({ host: v.host, port: v.port || 587, secure: v.port === 465, auth: v.user ? { user: v.user, pass: v.password } : undefined, connectionTimeout: 10000, greetingTimeout: 10000, socketTimeout: 15000 })
        : createTransport({ jsonTransport: true }),
    };
    return this.cached;
  }

  async send(m: Mail): Promise<boolean> {
    const to = Array.isArray(m.to) ? m.to.join(', ') : m.to;
    const c = await this.current();
    try {
      const info = await c.transport.sendMail({ from: c.from, to, subject: m.subject, text: m.text });
      if (!c.real) {
        const dev = process.env.NODE_ENV !== 'production';
        await this.logs.write({ level: dev ? 'info' : 'warn', type: 'system', action: 'mail.not_sent', message: `SMTP not configured. Email "${m.subject}" to ${to} was not sent`, meta: dev ? JSON.parse((info as any).message) : undefined });
        return false;
      }
      return true;
    } catch (e) {
      await this.logs.write({ level: 'warn', type: 'system', action: 'mail.failed', message: `Email "${m.subject}" to ${to} failed: ${(e as Error).message}` });
      return false;
    }
  }

  /** For the "send a test email" button: reports the real outcome, including the server's error text. */
  async test(to: string): Promise<{ ok: boolean; message: string }> {
    const c = await this.current();
    if (!c.real) return { ok: false, message: 'No email server is set up yet. Enter the SMTP server and save first.' };
    try {
      await c.transport.verify();
      await c.transport.sendMail({ from: c.from, to, subject: 'Test email from your CMS', text: 'If you can read this, email is set up correctly.' });
      return { ok: true, message: `Sent to ${to}. Check that inbox (and spam).` };
    } catch (e) { return { ok: false, message: `The mail server said: ${(e as Error).message}` }; }
  }
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
