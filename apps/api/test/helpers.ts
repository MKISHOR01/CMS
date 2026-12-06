import { ValidationPipe } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { NestExpressApplication } from '@nestjs/platform-express';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/prisma/prisma.service';

export interface Ctx { app: NestExpressApplication; http: () => ReturnType<typeof request>; prisma: PrismaService; super: string }

export async function boot(): Promise<Ctx> {
  const mod = await Test.createTestingModule({ imports: [AppModule] }).compile();
  const app = mod.createNestApplication<NestExpressApplication>();
  app.set('trust proxy', true); // lets tests present different client addresses with X-Forwarded-For
  app.setGlobalPrefix('api/v1');
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  await app.init();
  const http = () => request(app.getHttpServer());
  const prisma = app.get(PrismaService);
  const res = await http().post('/api/v1/auth/login').send({ email: 'super@test.local', password: 'SuperPass123' });
  return { app, http, prisma, super: res.body.accessToken };
}

export const bearer = (t: string) => ({ Authorization: `Bearer ${t}` });
let n = 0;
export const uniq = (p = 'x') => `${p}${Date.now().toString(36)}${n++}`;

/** Creates a user through the API and returns a fresh access token for them. */
export async function makeUser(c: Ctx, role: 'admin' | 'editor', permissions?: string[], password = 'Password123') {
  const email = `${uniq('u')}@test.local`;
  const r = await c.http().post('/api/v1/users').set(bearer(c.super)).send({ email, name: 'T', password, role, ...(permissions ? { permissions } : {}) });
  if (r.status !== 201) throw new Error('makeUser failed ' + JSON.stringify(r.body));
  const login = await c.http().post('/api/v1/auth/login').send({ email, password });
  return { id: r.body.id as string, email, password, token: login.body.accessToken as string, refresh: login.body.refreshToken as string };
}

export async function makeScreen(c: Ctx, widgets: { type: string; props?: any; patch?: any }[] = []) {
  const key = uniq('s');
  const s = await c.http().post('/api/v1/screens').set(bearer(c.super)).send({ key, name: key });
  const ids: string[] = [];
  for (const w of widgets) {
    const r = await c.http().post(`/api/v1/screens/${s.body.id}/widgets`).set(bearer(c.super)).send({ type: w.type });
    ids.push(r.body.id);
    if (w.props || w.patch) await c.http().patch(`/api/v1/widgets/${r.body.id}`).set(bearer(c.super)).send({ ...(w.patch ?? {}), ...(w.props ? { props: w.props } : {}) });
  }
  return { id: s.body.id as string, key, widgetIds: ids };
}
