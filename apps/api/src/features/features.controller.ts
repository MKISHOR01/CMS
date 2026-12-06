import { BadRequestException, Body, Controller, Get, HttpCode, Param, Post, Put, UseGuards } from '@nestjs/common';
import { FEATURES, FEATURE_KEYS, INTEGRATIONS, IntegrationKey } from '@cms/shared';
import { IsEmail, IsObject } from 'class-validator';
import { JwtAuthGuard, Roles, RolesGuard } from '../common/auth';
import { IntegrationsService } from '../integrations/integrations.service';
import { MailService } from '../mail/mail.service';
import { StorageService } from '../storage/storage.service';
import { FeaturesService } from './features.service';

class FlagsDto { @IsObject() features: Record<string, boolean>; }
class ValuesDto { @IsObject() values: Record<string, unknown>; }
class TestMailDto { @IsEmail() to: string; }

/**
 * "Features & keys" screen. Super admin only on purpose: these switches and keys change what the whole site does,
 * so they are not a grantable tab.
 */
@Controller()
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('super_admin')
export class FeaturesController {
  constructor(private features: FeaturesService, private integrations: IntegrationsService, private mail: MailService, private storage: StorageService) {}

  /** Every feature with its state and which keys are still missing. */
  @Get('features')
  async list() {
    const flags = await this.features.flags();
    const resolved = Object.fromEntries(await Promise.all((Object.keys(INTEGRATIONS) as IntegrationKey[]).map(async (k) => [k, await this.integrations.resolved(k)])));
    const items = FEATURE_KEYS.map((key) => {
      const info = FEATURES[key];
      // "set" means saved here or provided by the server environment; a built-in default does not count
      const missing = info.needs
        .filter((n) => !['db', 'env'].includes(resolved[n.integration].sources[n.field]))
        .map((n) => ({ ...n, integrationLabel: INTEGRATIONS[n.integration].label, fieldLabel: INTEGRATIONS[n.integration].fields.find((f) => f.name === n.field)?.label ?? n.field }));
      const status = !flags[key] ? 'off' : missing.some((m) => m.required) ? 'needs_setup' : missing.length ? 'attention' : 'ready';
      return { key, label: info.label, description: info.description, group: info.group, note: info.note, enabled: flags[key], status, missing };
    });
    return { items };
  }

  @Put('features')
  async setFeatures(@Body() b: FlagsDto) {
    await this.features.set(b.features);
    return this.list();
  }

  @Get('integrations')
  async integrationsList() { return Promise.all((Object.keys(INTEGRATIONS) as IntegrationKey[]).map((k) => this.integrations.view(k))); }

  @Put('integrations/:key')
  async setIntegration(@Body() b: ValuesDto, @Param('key') key: string) {
    const k = this.known(key);
    await this.integrations.set(k, b.values);
    if (k === 'email') this.mail.reset();
    if (k === 'storage' || k === 'urls') this.storage.reset();
    return this.integrations.view(k);
  }

  /** Sends one real message with the SAVED settings so the super admin knows email works. */
  @Post('integrations/email/test') @HttpCode(200)
  async testEmail(@Body() b: TestMailDto) { return this.mail.test(b.to); }

  /** Writes, reads and deletes a tiny file with the SAVED storage settings. */
  @Post('integrations/storage/test') @HttpCode(200)
  async testStorage() { return this.storage.test(); }

  private known(key: string): IntegrationKey {
    if (!(key in INTEGRATIONS)) throw new BadRequestException(`Unknown integration "${key}"`);
    return key as IntegrationKey;
  }
}
