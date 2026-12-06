import { Injectable, Module, OnModuleInit } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { LogsService } from '../logs/logs.service';
import { PrismaService } from '../prisma/prisma.service';

/**
 * On the very first start of a fresh database, creates the first super admin from
 * SEED_SUPERADMIN_EMAIL / SEED_SUPERADMIN_PASSWORD. After any user exists it does nothing,
 * so changing those variables later never resets or adds accounts.
 */
@Injectable()
export class BootstrapService implements OnModuleInit {
  constructor(private prisma: PrismaService, private logs: LogsService) {}

  async onModuleInit() {
    const email = process.env.SEED_SUPERADMIN_EMAIL?.toLowerCase();
    const password = process.env.SEED_SUPERADMIN_PASSWORD;
    if (!email || !password || (await this.prisma.user.count()) > 0) return;
    if (password.length < 12 && process.env.NODE_ENV === 'production') throw new Error('SEED_SUPERADMIN_PASSWORD must be at least 12 characters in production');
    await this.prisma.user.create({ data: { email, name: 'Super Admin', role: 'super_admin', passwordHash: await bcrypt.hash(password, 10) } });
    await this.logs.write({ level: 'warn', type: 'system', action: 'bootstrap', message: `First super admin created (${email}). Sign in and change the password.` });
  }
}

@Module({ providers: [BootstrapService] })
export class BootstrapModule {}
