import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();
const j = JSON.stringify;

async function main() {
  const email = (process.env.SEED_SUPERADMIN_EMAIL ?? 'super@cms.local').toLowerCase();
  const password = process.env.SEED_SUPERADMIN_PASSWORD ?? 'ChangeMe123!';
  await prisma.user.upsert({
    where: { email }, update: {},
    create: { email, name: 'Super Admin', role: 'super_admin', passwordHash: await bcrypt.hash(password, 10) },
  });

  if (!(await prisma.screen.findUnique({ where: { key: 'home' } }))) {
    const screen = await prisma.screen.create({
      data: { key: 'home', name: 'Home', title: 'Welcome', showInNav: true, navIcon: 'home', navOrder: 0 },
    });
    const img = (n: number) => `https://picsum.photos/seed/cms${n}/900/400`;
    const widgets = [
      { type: 'carousel', name: 'Hero carousel', props: { autoplay: true, intervalMs: 4000, showDots: true, items: [
        { title: 'Summer sale', subtitle: 'Up to 50% off', image: img(1), actionType: 'none' },
        { title: 'New arrivals', subtitle: 'Fresh this week', image: img(2), actionType: 'none' },
        { title: 'Free shipping', subtitle: 'On orders over $50', image: img(3), actionType: 'none' } ] }, style: { height: 200, borderRadius: 12 } },
      { type: 'text', name: 'Heading', props: { text: 'Featured', variant: 'heading', align: 'left' }, style: { padding: 4 } },
      { type: 'grid', name: 'Categories', props: { columns: 2, items: [
        { title: 'Shoes', image: img(4) }, { title: 'Bags', image: img(5) }, { title: 'Watches', image: img(6) }, { title: 'Hats', image: img(7) } ] },
        responsive: { tablet: { columns: 3 }, desktop: { columns: 4 } } },
      { type: 'banner', name: 'Promo', props: { title: 'Join our newsletter', subtitle: 'Get 10% off', image: img(8), buttonLabel: 'Sign up', actionType: 'none' }, style: { height: 180, borderRadius: 12 } },
    ];
    await prisma.widget.createMany({
      data: widgets.map((w, i) => ({
        screenId: screen.id, type: w.type, name: w.name, order: i,
        props: j(w.props), style: j((w as any).style ?? {}), responsive: j((w as any).responsive ?? {}),
      })),
    });
    // publish v1
    const full = await prisma.widget.findMany({ where: { screenId: screen.id }, orderBy: { order: 'asc' } });
    const parse = (s: string) => JSON.parse(s);
    const editor = full.map((w) => ({ ...w, props: parse(w.props), style: parse(w.style), responsive: parse(w.responsive) }));
    await prisma.screenVersion.create({ data: { screenId: screen.id, version: 1, createdBy: 'seed', snapshot: j({
      screen: { key: 'home', name: 'Home', title: 'Welcome', background: null },
      widgets: editor.map((w) => ({ id: w.id, type: w.type, props: w.props, style: w.style, responsive: w.responsive, dataSourceId: null })),
      editor,
    }) } });
    await prisma.screen.update({ where: { id: screen.id }, data: { publishedVersion: 1 } });
  }
  console.log(`Seeded. Login: ${email} / ${password}`);
}
main().finally(() => prisma.$disconnect());
