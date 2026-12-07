/**
 * Demo data for KK Shop: cuisines, 8 restaurants with menus, a restaurant staff login and a CMS home page.
 * Safe to run again. It only adds what is missing and never overwrites what you edited.
 * Run: npm run db:seed:shop -w @cms/api   (the same data can be added from the dashboard: Templates)
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import { seedFoodDemo } from '../src/platform/food-demo';
const prisma = new PrismaClient();
seedFoodDemo(prisma, { setHome: true })
  .then((r) => console.log(`KK Shop demo data ready (${r.added} restaurants added). Restaurant login: ${r.staffEmail} / ${r.staffPassword}`))
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
