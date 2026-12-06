/**
 * Demo data for KK Shop: cuisines, 8 restaurants with menus, a restaurant staff login and a CMS home page.
 * Safe to run again. It only adds what is missing and never overwrites what you edited.
 * Run: npm run db:seed:shop -w @cms/api
 */
import 'dotenv/config';
import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';
import { DAYS } from '@cms/shared';

const prisma = new PrismaClient();
const j = JSON.stringify;
const pic = (seed: string, w = 800, h = 500) => `https://picsum.photos/seed/${seed}/${w}/${h}`;
const rs = (n: number) => Math.round(n * 100); // rupees to paise
const HOME_KEY = 'kk-home';

const CUISINES = ['North Indian', 'South Indian', 'Biryani', 'Chinese', 'Pizza', 'Burgers', 'Desserts', 'Healthy'];

type Item = { name: string; price: number; veg?: boolean; best?: boolean; desc?: string; options?: any[] };
type Rest = { slug: string; name: string; cuisines: string[]; veg?: boolean; cost: number; prep: number; min: number; rating: number; votes: number; lat: number; lng: number; menu: Record<string, Item[]> };
const SIZE = { name: 'Size', required: true, choices: [{ name: 'Regular', price: 0 }, { name: 'Large', price: rs(80) }] };
const SPICE = { name: 'Spice level', required: true, choices: [{ name: 'Mild', price: 0 }, { name: 'Medium', price: 0 }, { name: 'Hot', price: 0 }] };
const EXTRAS = { name: 'Extras', multi: true, max: 3, choices: [{ name: 'Extra cheese', price: rs(40) }, { name: 'Extra sauce', price: rs(15) }, { name: 'Raita', price: rs(25) }] };

const RESTAURANTS: Rest[] = [
  { slug: 'hyderabad-biryani-house', name: 'Hyderabad Biryani House', cuisines: ['Biryani', 'North Indian'], cost: 500, prep: 30, min: rs(150), rating: 4.4, votes: 820, lat: 17.3850, lng: 78.4867, menu: {
    Biryani: [{ name: 'Chicken Dum Biryani', price: rs(279), veg: false, best: true, desc: 'Slow-cooked basmati with spiced chicken', options: [SPICE, EXTRAS] }, { name: 'Mutton Biryani', price: rs(349), veg: false, options: [SPICE] }, { name: 'Veg Biryani', price: rs(219), veg: true, options: [SPICE] }],
    Starters: [{ name: 'Chicken 65', price: rs(229), veg: false, best: true }, { name: 'Paneer Tikka', price: rs(219), veg: true }],
    Sides: [{ name: 'Mirchi Ka Salan', price: rs(60), veg: true }, { name: 'Raita', price: rs(40), veg: true }] } },
  { slug: 'dosa-corner', name: 'Dosa Corner', cuisines: ['South Indian'], veg: true, cost: 250, prep: 20, min: rs(99), rating: 4.5, votes: 1340, lat: 17.4010, lng: 78.4700, menu: {
    Dosas: [{ name: 'Masala Dosa', price: rs(99), best: true }, { name: 'Ghee Roast', price: rs(119) }, { name: 'Mysore Masala Dosa', price: rs(129) }],
    'Idli & Vada': [{ name: 'Idli (3 pcs)', price: rs(60) }, { name: 'Medu Vada (2 pcs)', price: rs(70) }],
    Beverages: [{ name: 'Filter Coffee', price: rs(40) }] } },
  { slug: 'slice-of-italy', name: 'Slice of Italy', cuisines: ['Pizza', 'Desserts'], cost: 600, prep: 30, min: rs(250), rating: 4.2, votes: 410, lat: 17.4200, lng: 78.4500, menu: {
    Pizzas: [{ name: 'Margherita', price: rs(249), veg: true, best: true, options: [SIZE, EXTRAS] }, { name: 'Pepperoni', price: rs(349), veg: false, options: [SIZE, EXTRAS] }, { name: 'Farmhouse', price: rs(329), veg: true, options: [SIZE, EXTRAS] }],
    Desserts: [{ name: 'Tiramisu', price: rs(179), veg: true }, { name: 'Choco Lava Cake', price: rs(99), veg: true }] } },
  { slug: 'wok-and-roll', name: 'Wok & Roll', cuisines: ['Chinese'], cost: 400, prep: 25, min: rs(150), rating: 4.0, votes: 265, lat: 17.3700, lng: 78.5000, menu: {
    Noodles: [{ name: 'Hakka Noodles (Veg)', price: rs(169), veg: true, options: [SPICE] }, { name: 'Chicken Schezwan Noodles', price: rs(199), veg: false, options: [SPICE] }],
    'Rice & Starters': [{ name: 'Veg Fried Rice', price: rs(159), veg: true }, { name: 'Chilli Chicken', price: rs(219), veg: false, best: true }, { name: 'Manchurian (Veg)', price: rs(179), veg: true }] } },
  { slug: 'burger-barn', name: 'Burger Barn', cuisines: ['Burgers'], cost: 350, prep: 20, min: rs(120), rating: 4.3, votes: 590, lat: 17.4100, lng: 78.4400, menu: {
    Burgers: [{ name: 'Classic Veg Burger', price: rs(129), veg: true, options: [EXTRAS] }, { name: 'Crispy Chicken Burger', price: rs(179), veg: false, best: true, options: [EXTRAS] }, { name: 'Double Cheese Burger', price: rs(219), veg: false, options: [EXTRAS] }],
    Sides: [{ name: 'French Fries', price: rs(89), veg: true, options: [SIZE] }, { name: 'Thick Shake', price: rs(129), veg: true }] } },
  { slug: 'punjabi-tadka', name: 'Punjabi Tadka', cuisines: ['North Indian'], cost: 450, prep: 30, min: rs(180), rating: 4.1, votes: 310, lat: 17.3600, lng: 78.4600, menu: {
    Curries: [{ name: 'Butter Chicken', price: rs(299), veg: false, best: true }, { name: 'Dal Makhani', price: rs(219), veg: true }, { name: 'Paneer Butter Masala', price: rs(249), veg: true }],
    Breads: [{ name: 'Butter Naan', price: rs(49), veg: true }, { name: 'Tandoori Roti', price: rs(29), veg: true }] } },
  { slug: 'green-bowl', name: 'Green Bowl', cuisines: ['Healthy'], veg: true, cost: 400, prep: 15, min: rs(150), rating: 4.6, votes: 150, lat: 17.3950, lng: 78.4950, menu: {
    Bowls: [{ name: 'Quinoa Power Bowl', price: rs(249), best: true }, { name: 'Greek Salad', price: rs(199) }, { name: 'Hummus Wrap', price: rs(179) }],
    Juices: [{ name: 'Cold-pressed Orange', price: rs(129) }] } },
  { slug: 'sweet-tooth', name: 'Sweet Tooth', cuisines: ['Desserts'], veg: true, cost: 300, prep: 15, min: rs(100), rating: 4.7, votes: 980, lat: 17.4050, lng: 78.4800, menu: {
    Cakes: [{ name: 'Chocolate Truffle Slice', price: rs(119), best: true }, { name: 'Red Velvet Slice', price: rs(129) }],
    'Ice Cream': [{ name: 'Gulab Jamun with Ice Cream', price: rs(99) }, { name: 'Brownie Sundae', price: rs(149) }] } },
];

async function main() {
  // cuisines
  for (const [i, name] of CUISINES.entries()) {
    await prisma.cuisine.upsert({ where: { name }, update: {}, create: { name, sort: i, image: pic(`cuisine-${name.replace(/\W/g, '')}`, 200, 200) } });
  }
  // restaurants (a restaurant that already exists is left exactly as it is)
  const hours = j(Object.fromEntries(DAYS.map((d) => [d, [{ open: '08:00', close: '23:30' }]])));
  let added = 0;
  for (const r of RESTAURANTS) {
    if (await prisma.restaurant.findUnique({ where: { slug: r.slug } })) continue;
    const rest = await prisma.restaurant.create({ data: {
      slug: r.slug, name: r.name, description: `${r.cuisines.join(' · ')}. Demo restaurant.`, image: pic(r.slug),
      cuisines: j(r.cuisines), isVeg: !!r.veg, address: 'Demo address, Hyderabad', city: 'Hyderabad', lat: r.lat, lng: r.lng, phone: '+919000000000',
      openingHours: hours, prepMinutes: r.prep, costForTwo: rs(r.cost), minOrder: r.min, deliveryRadiusKm: 12, rating: r.rating, ratingCount: r.votes,
    } });
    let c = 0;
    for (const [catName, items] of Object.entries(r.menu)) {
      const cat = await prisma.menuCategory.create({ data: { restaurantId: rest.id, name: catName, sort: c++ } });
      await prisma.menuItem.createMany({ data: items.map((it, k) => ({
        restaurantId: rest.id, categoryId: cat.id, name: it.name, description: it.desc ?? null, image: pic(`${r.slug}-${it.name.replace(/\W/g, '')}`, 300, 240),
        price: it.price, isVeg: it.veg ?? r.veg ?? true, bestseller: !!it.best, sort: k, options: j(it.options ?? []),
      })) });
    }
    added++;
  }
  // a restaurant staff login for the first restaurant
  const staffEmail = (process.env.SEED_RESTAURANT_EMAIL ?? 'biryani@kkshop.local').toLowerCase();
  const staffPassword = process.env.SEED_RESTAURANT_PASSWORD ?? 'ChangeMe123!';
  const first = await prisma.restaurant.findUnique({ where: { slug: RESTAURANTS[0].slug } });
  if (first) {
    await prisma.user.upsert({ where: { email: staffEmail }, update: {}, create: { email: staffEmail, name: 'Biryani House Staff', role: 'restaurant', restaurantId: first.id, passwordHash: await bcrypt.hash(staffPassword, 10) } });
  }
  // the CMS home page: carousel + cuisines + restaurants (the existing "home" screen is not touched)
  let screen = await prisma.screen.findUnique({ where: { key: HOME_KEY } });
  if (!screen) {
    screen = await prisma.screen.create({ data: { key: HOME_KEY, name: 'KK Shop home', title: 'KK Shop', showInNav: false, navOrder: 0 } });
    const widgets = [
      { type: 'carousel', name: 'Offers', props: { autoplay: true, intervalMs: 4500, showDots: true, items: [
        { title: 'Hungry? We deliver.', subtitle: 'Pay cash when it arrives', image: pic('kk-offer1', 1200, 500), actionType: 'navigate', actionValue: 'shop:restaurants' },
        { title: 'Biryani night', subtitle: 'Hot and fresh', image: pic('kk-offer2', 1200, 500), actionType: 'navigate', actionValue: 'shop:restaurants?cuisine=Biryani' },
        { title: 'Something sweet', subtitle: 'Desserts delivered', image: pic('kk-offer3', 1200, 500), actionType: 'navigate', actionValue: 'shop:restaurants?cuisine=Desserts' } ] }, style: { height: 200, borderRadius: 14 } },
      { type: 'cuisines', name: 'Cuisines', props: { heading: "What's on your mind?", limit: 12 }, style: {} },
      { type: 'restaurants', name: 'Top restaurants', props: { heading: 'Top rated near you', limit: 8, sort: 'rating', layout: 'grid', columns: 3 }, style: {}, responsive: { mobile: { columns: 1 }, tablet: { columns: 2 } } },
    ];
    await prisma.widget.createMany({ data: widgets.map((w, i) => ({ screenId: screen!.id, type: w.type, name: w.name, order: i, props: j(w.props), style: j(w.style), responsive: j((w as any).responsive ?? {}) })) });
    const full = await prisma.widget.findMany({ where: { screenId: screen.id }, orderBy: { order: 'asc' } });
    const editor = full.map((w) => ({ ...w, props: JSON.parse(w.props), style: JSON.parse(w.style), responsive: JSON.parse(w.responsive) }));
    await prisma.screenVersion.create({ data: { screenId: screen.id, version: 1, createdBy: 'seed-shop', snapshot: j({
      screen: { key: HOME_KEY, name: 'KK Shop home', title: 'KK Shop', background: null },
      widgets: editor.map((w) => ({ id: w.id, type: w.type, props: w.props, style: w.style, responsive: w.responsive, dataSourceId: null })), editor,
    }) } });
    await prisma.screen.update({ where: { id: screen.id }, data: { publishedVersion: 1 } });
  }
  // brand: make it the home page. The old home key is remembered so it can be switched back.
  const row = await prisma.setting.findUnique({ where: { key: 'site' } });
  const site = row ? JSON.parse(row.value) : {};
  if (site.homeScreenKey !== HOME_KEY) {
    await prisma.setting.upsert({ where: { key: 'shopSeed' }, update: {}, create: { key: 'shopSeed', value: j({ previousHomeScreenKey: site.homeScreenKey ?? 'home', previousSiteName: site.siteName ?? null }) } });
    await prisma.setting.upsert({ where: { key: 'site' }, update: { value: j({ ...site, siteName: 'KK Shop', homeScreenKey: HOME_KEY }) }, create: { key: 'site', value: j({ siteName: 'KK Shop', homeScreenKey: HOME_KEY }) } });
    const tRow = await prisma.setting.findUnique({ where: { key: 'theme' } });
    const theme = tRow ? JSON.parse(tRow.value) : {};
    await prisma.setting.upsert({ where: { key: 'theme' }, update: { value: j({ ...theme, primary: '#f97316', secondary: '#16a34a' }) }, create: { key: 'theme', value: j({ primary: '#f97316', secondary: '#16a34a' }) } });
  }
  console.log(`KK Shop demo data ready (${added} restaurants added). Restaurant login: ${staffEmail} / ${staffPassword}`);
}
main().catch((e) => { console.error(e); process.exit(1); }).finally(() => prisma.$disconnect());
