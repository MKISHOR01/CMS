import 'reflect-metadata';
import 'dotenv/config';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { NestExpressApplication } from '@nestjs/platform-express';
import helmet from 'helmet';
import { AppModule } from './app.module';
import { UPLOAD_DIR } from './uploads/uploads.controller';

/** Refuse to start in production with missing or placeholder secrets. */
function checkSecrets() {
  if (process.env.NODE_ENV !== 'production') return;
  const bad = (v?: string) => !v || v.length < 32 || /change-?me/i.test(v);
  const problems = [bad(process.env.JWT_ACCESS_SECRET) && 'JWT_ACCESS_SECRET', bad(process.env.JWT_REFRESH_SECRET) && 'JWT_REFRESH_SECRET'].filter(Boolean);
  if (process.env.JWT_ACCESS_SECRET && process.env.JWT_ACCESS_SECRET === process.env.JWT_REFRESH_SECRET) problems.push('JWT secrets must differ');
  if (problems.length) throw new Error(`Unsafe configuration for production: ${problems.join(', ')} must be random strings of 32+ characters`);
}

async function bootstrap() {
  checkSecrets();
  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  // set TRUST_PROXY=1 behind one reverse proxy so req.ip (rate limits) is the visitor, not the proxy
  if (process.env.TRUST_PROXY) app.set('trust proxy', /^\d+$/.test(process.env.TRUST_PROXY) ? Number(process.env.TRUST_PROXY) : process.env.TRUST_PROXY);
  app.use(helmet({ crossOriginResourcePolicy: { policy: 'cross-origin' } })); // images are loaded by the website and apps
  app.setGlobalPrefix('api/v1');
  app.enableCors({ origin: (process.env.CORS_ORIGINS ?? '*').split(','), credentials: true });
  app.useGlobalPipes(new ValidationPipe({ whitelist: true, transform: true }));
  app.useStaticAssets(UPLOAD_DIR, { prefix: '/uploads', maxAge: '30d', immutable: true });
  const port = Number(process.env.PORT) || 4000;
  await app.listen(port, '0.0.0.0');
  console.log(`API running on http://localhost:${port}/api/v1`);
}
bootstrap();
