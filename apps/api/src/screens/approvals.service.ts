import { BadRequestException, ForbiddenException, Injectable, NotFoundException } from '@nestjs/common';
import { MailService } from '../mail/mail.service';
import { PrismaService } from '../prisma/prisma.service';
import { FeaturesService } from '../features/features.service';
import { IntegrationsService } from '../integrations/integrations.service';
import { effectivePermissions } from '@cms/shared';
import { parseJson } from '../common/json';
import { ScreensService } from './screens.service';

/** Optional review step: with "require approval" on, only approvers publish directly; everyone else sends a request. */
@Injectable()
export class ApprovalsService {
  constructor(private prisma: PrismaService, private features: FeaturesService, private screens: ScreensService, private mail: MailService, private integrations: IntegrationsService) {}

  isApprover(user: { role: string; permissions?: string[] }) { return user.role === 'super_admin' || !!user.permissions?.includes('approvals'); }

  async requiresApproval(user: { role: string; permissions?: string[] }) {
    return (await this.features.isOn('approvals')) && !this.isApprover(user);
  }

  async ensureCanPublishDirectly(user: { role: string; permissions?: string[] }) {
    if (await this.requiresApproval(user)) throw new ForbiddenException('Publishing needs approval. Send a publish request instead.');
  }

  async request(screenId: string, user: { email: string }, note?: string) {
    const screen = await this.prisma.screen.findUnique({ where: { id: screenId } });
    if (!screen) throw new NotFoundException('Screen not found');
    // only the latest request for a screen stays pending
    await this.prisma.publishRequest.updateMany({ where: { screenId, status: 'pending' }, data: { status: 'cancelled', reviewedAt: new Date() } });
    const snapshot = await this.screens.snapshotOf(screenId);
    const r = await this.prisma.publishRequest.create({ data: { screenId, snapshot: JSON.stringify(snapshot), note: note?.slice(0, 500), requestedBy: user.email } });
    this.notifyApprovers(screen.name, user.email, note).catch(() => undefined);
    return { id: r.id, status: r.status };
  }

  private async notifyApprovers(screenName: string, by: string, note?: string) {
    const users = await this.prisma.user.findMany({ where: { active: true } });
    const to = users.filter((u) => u.role === 'super_admin' || effectivePermissions(u.role, u.permissions).includes('approvals')).map((u) => u.email);
    if (!to.length) return;
    const admin = await this.integrations.url('adminUrl');
    await this.mail.send({ to, subject: `Publish request: ${screenName}`, text: `${by} asked to publish "${screenName}".${note ? `\n\nNote: ${note}` : ''}\n\nReview it: ${admin}/approvals` });
  }

  async list(status?: string) {
    const rows = await this.prisma.publishRequest.findMany({
      where: status ? { status } : {}, orderBy: { createdAt: 'desc' }, take: 100, include: { screen: { select: { id: true, key: true, name: true } } },
    });
    return rows.map(({ snapshot, ...r }) => r);
  }

  /** For one screen: lets a requester see whether their request is still waiting. */
  forScreen(screenId: string) {
    return this.prisma.publishRequest.findMany({
      where: { screenId }, orderBy: { createdAt: 'desc' }, take: 5,
      select: { id: true, status: true, note: true, requestedBy: true, reviewedBy: true, reviewNote: true, createdAt: true, reviewedAt: true },
    });
  }

  async get(id: string) {
    const r = await this.prisma.publishRequest.findUnique({ where: { id }, include: { screen: { select: { id: true, key: true, name: true } } } });
    if (!r) throw new NotFoundException('Request not found');
    return { ...r, snapshot: parseJson(r.snapshot, {}) };
  }

  /** Publishes exactly the snapshot the reviewer saw, even if the draft changed afterwards. */
  async approve(id: string, reviewer: string, note?: string) {
    const r = await this.prisma.publishRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Request not found');
    if (r.status !== 'pending') throw new BadRequestException(`This request was already ${r.status}`);
    const { version } = await this.screens.publishSnapshot(r.screenId, parseJson(r.snapshot, {}), `${r.requestedBy} (approved by ${reviewer})`);
    await this.prisma.publishRequest.update({ where: { id }, data: { status: 'approved', reviewedBy: reviewer, reviewNote: note?.slice(0, 500), reviewedAt: new Date() } });
    this.mail.send({ to: r.requestedBy, subject: 'Your publish request was approved', text: `Your changes are live (version ${version}).${note ? `\n\nNote from ${reviewer}: ${note}` : ''}` }).catch(() => undefined);
    return { version };
  }

  async reject(id: string, reviewer: string, note?: string) {
    const r = await this.prisma.publishRequest.findUnique({ where: { id } });
    if (!r) throw new NotFoundException('Request not found');
    if (r.status !== 'pending') throw new BadRequestException(`This request was already ${r.status}`);
    await this.prisma.publishRequest.update({ where: { id }, data: { status: 'rejected', reviewedBy: reviewer, reviewNote: note?.slice(0, 500), reviewedAt: new Date() } });
    this.mail.send({ to: r.requestedBy, subject: 'Your publish request was not approved', text: `Your request was not approved.${note ? `\n\nNote from ${reviewer}: ${note}` : ''}` }).catch(() => undefined);
    return { ok: true };
  }
}
