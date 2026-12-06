import { Global, Injectable, Module } from '@nestjs/common';
import { createTransport, Transporter } from 'nodemailer';
import { LogsService } from '../logs/logs.service';

export interface Mail { to: string | string[]; subject: string; text: string }

/**
 * SMTP when SMTP_HOST is set. Otherwise nothing is sent: the message is recorded in the logs (outside production)
 * so password-reset and notification flows can be tried locally.
 */
@Injectable()
export class MailService {
  private transport: Transporter;
  readonly real = !!process.env.SMTP_HOST;
  constructor(private logs: LogsService) {
    this.transport = this.real
      ? createTransport({
          host: process.env.SMTP_HOST, port: Number(process.env.SMTP_PORT) || 587, secure: Number(process.env.SMTP_PORT) === 465,
          auth: process.env.SMTP_USER ? { user: process.env.SMTP_USER, pass: process.env.SMTP_PASS } : undefined,
        })
      : createTransport({ jsonTransport: true });
  }

  async send(m: Mail): Promise<boolean> {
    const to = Array.isArray(m.to) ? m.to.join(', ') : m.to;
    try {
      const info = await this.transport.sendMail({ from: process.env.MAIL_FROM ?? 'CMS <no-reply@localhost>', to, subject: m.subject, text: m.text });
      if (!this.real) {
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
}

@Global()
@Module({ providers: [MailService], exports: [MailService] })
export class MailModule {}
