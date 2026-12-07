import { FeatureKey } from '@cms/shared';
/**
 * Starter templates: ready-made combinations of modules, collections, sample records and pages.
 * Applying one only ADDS what is missing (it never edits or deletes what already exists).
 */
export interface TemplateModel { key: string; def: Record<string, unknown>; records: Record<string, unknown>[] }
export interface TemplateScreen { key: string; name: string; title: string; widgets: { type: string; props: Record<string, unknown>; style?: Record<string, unknown> }[] }
export interface Template {
  key: string; name: string; description: string; includes: string[];
  features: FeatureKey[]; models: TemplateModel[]; screens: TemplateScreen[];
  /** bookable services (Bookings module); added only when no service exists yet */
  services?: Record<string, unknown>[];
  /** store products; added only when the store has no products yet. `category` is a name, created if missing */
  products?: (Record<string, unknown> & { category?: string })[];
  /** the page to offer as the website home page */
  homeScreen?: string;
  /** food delivery adds restaurants, menus and orders through its own seeder */
  food?: boolean;
}
const pic = (seed: string, w = 800, h = 500) => `https://picsum.photos/seed/${seed}/${w}/${h}`;
const heading = (text: string) => ({ type: 'text', props: { text, variant: 'heading', align: 'left' } });
const list = (model: string, heading_: string, extra: Record<string, unknown> = {}) => ({ type: 'dataList', props: { heading: heading_, model, sort: 'newest', limit: 12, layout: 'grid', columns: 3, ...extra } });

export const TEMPLATES: Template[] = [
  {
    key: 'blog', name: 'Blog / news', description: 'Articles with a cover picture, category and author. Each article gets its own page.',
    includes: ['Collection "Articles"', '3 sample articles', 'A "Blog" page'],
    features: ['records'], homeScreen: 'blog',
    models: [{
      key: 'articles',
      def: {
        name: 'Article', pluralName: 'Articles', titleField: 'title', subtitleField: 'category', imageField: 'cover', description: 'News and stories',
        fields: [
          { name: 'title', label: 'Title', type: 'text', required: true, maxLength: 140 },
          { name: 'category', label: 'Category', type: 'select', options: ['News', 'Guides', 'Stories'], required: true },
          { name: 'cover', label: 'Cover picture', type: 'image' },
          { name: 'summary', label: 'Summary', type: 'textarea', maxLength: 400 },
          { name: 'body', label: 'Article', type: 'textarea' },
          { name: 'author', label: 'Author', type: 'text' },
          { name: 'publishedOn', label: 'Published on', type: 'date' },
        ],
      },
      records: [
        { title: 'Welcome to our new site', category: 'News', cover: pic('blog1'), summary: 'A quick tour of what is new.', body: 'This is a sample article. Edit or delete it in Custom data.', author: 'The team', publishedOn: '2026-01-05' },
        { title: 'Five tips to get started', category: 'Guides', cover: pic('blog2'), summary: 'Simple ideas for your first week.', body: 'Sample content. Replace it with your own.', author: 'The team', publishedOn: '2026-01-12' },
        { title: 'Our story', category: 'Stories', cover: pic('blog3'), summary: 'How it all began.', body: 'Sample content. Replace it with your own.', author: 'The team', publishedOn: '2026-01-20' },
      ],
    }],
    screens: [{ key: 'blog', name: 'Blog', title: 'Blog', widgets: [heading('Latest articles'), list('articles', '')] }],
  },
  {
    key: 'directory', name: 'Business directory', description: 'A searchable list of businesses, places or people, each with its own page.',
    includes: ['Collection "Listings"', '3 sample listings', 'A "Directory" page'],
    features: ['records'], homeScreen: 'directory',
    models: [{
      key: 'listings',
      def: {
        name: 'Listing', pluralName: 'Listings', titleField: 'name', subtitleField: 'category', imageField: 'photo', description: 'Find what you need nearby',
        fields: [
          { name: 'name', label: 'Name', type: 'text', required: true },
          { name: 'category', label: 'Category', type: 'select', options: ['Food', 'Services', 'Shopping', 'Health'], required: true },
          { name: 'photo', label: 'Photo', type: 'image' },
          { name: 'city', label: 'City', type: 'text' },
          { name: 'phone', label: 'Phone', type: 'text' },
          { name: 'website', label: 'Website', type: 'url' },
          { name: 'about', label: 'About', type: 'textarea' },
        ],
      },
      records: [
        { name: 'Corner Cafe', category: 'Food', photo: pic('dir1'), city: 'Hyderabad', phone: '+91 90000 00001', about: 'Sample listing. Edit it in Custom data.' },
        { name: 'City Plumbing', category: 'Services', photo: pic('dir2'), city: 'Hyderabad', phone: '+91 90000 00002', about: 'Sample listing.' },
        { name: 'Green Pharmacy', category: 'Health', photo: pic('dir3'), city: 'Hyderabad', phone: '+91 90000 00003', about: 'Sample listing.' },
      ],
    }],
    screens: [{ key: 'directory', name: 'Directory', title: 'Directory', widgets: [heading('Find a business'), list('listings', '', { sort: 'title' })] }],
  },
  {
    key: 'courses', name: 'Courses / classes', description: 'A catalogue of courses or classes with level, price and details.',
    includes: ['Collection "Courses"', '3 sample courses', 'A "Courses" page'],
    features: ['records'], homeScreen: 'courses',
    models: [{
      key: 'courses',
      def: {
        name: 'Course', pluralName: 'Courses', titleField: 'title', subtitleField: 'level', imageField: 'cover', description: 'Learn something new',
        fields: [
          { name: 'title', label: 'Title', type: 'text', required: true },
          { name: 'level', label: 'Level', type: 'select', options: ['Beginner', 'Intermediate', 'Advanced'], required: true },
          { name: 'cover', label: 'Cover picture', type: 'image' },
          { name: 'price', label: 'Price (₹)', type: 'number', min: 0 },
          { name: 'duration', label: 'Duration', type: 'text' },
          { name: 'description', label: 'Description', type: 'textarea' },
          { name: 'signup', label: 'Sign-up link', type: 'url' },
        ],
      },
      records: [
        { title: 'Web basics', level: 'Beginner', cover: pic('crs1'), price: 1999, duration: '4 weeks', description: 'Sample course. Edit it in Custom data.' },
        { title: 'Data analysis', level: 'Intermediate', cover: pic('crs2'), price: 3999, duration: '6 weeks', description: 'Sample course.' },
        { title: 'Advanced design', level: 'Advanced', cover: pic('crs3'), price: 5999, duration: '8 weeks', description: 'Sample course.' },
      ],
    }],
    screens: [{ key: 'courses', name: 'Courses', title: 'Courses', widgets: [heading('Our courses'), list('courses', '', { sort: 'manual' })] }],
  },
  {
    key: 'appointments', name: 'Appointments (salon, clinic, classes)', description: 'Customers pick a service, a day and a time. Your team confirms bookings in the dashboard.',
    includes: ['3 sample services with weekly hours', 'A "Book now" page', 'Visitor sign-in and Bookings switched on'],
    features: ['bookings', 'accounts'], homeScreen: 'book-now', models: [],
    services: [
      { name: 'Consultation', description: 'A first conversation. Sample service: edit it in Bookable services.', durationMin: 30, price: 30000, capacity: 1, hours: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, [{ open: '09:00', close: '18:00' }]])) },
      { name: 'Standard session', description: 'Sample service.', durationMin: 60, price: 80000, capacity: 1, hours: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, [{ open: '09:00', close: '18:00' }]])) },
      { name: 'Group class', description: 'Sample service. Up to 8 people share each slot.', durationMin: 60, price: 20000, capacity: 8, hours: Object.fromEntries(['mon', 'tue', 'wed', 'thu', 'fri', 'sat'].map((d) => [d, [{ open: '09:00', close: '18:00' }]])) },
    ],
    screens: [{ key: 'book-now', name: 'Book now', title: 'Book now', widgets: [heading('Book an appointment'), { type: 'bookableServices', props: { heading: '', limit: 12, layout: 'grid', columns: 3 } }] }],
  },
  {
    key: 'online-store', name: 'Online store', description: 'Products with pictures, sizes and stock, a cart, cash-on-delivery checkout and order tracking.',
    includes: ['2 categories and 6 sample products', 'A "Shop" page', 'Visitor sign-in and the Online store switched on'],
    features: ['store', 'accounts'], homeScreen: 'shop-home', models: [],
    products: [
      { category: 'Clothing', name: 'Classic T-shirt', price: 49900, comparePrice: 59900, stock: 40, featured: true, image: pic('st1', 600, 600), description: 'Sample product. Edit it in Products.', options: [{ name: 'Size', required: true, choices: [{ name: 'S', price: 0 }, { name: 'M', price: 0 }, { name: 'L', price: 0 }, { name: 'XL', price: 5000 }] }] },
      { category: 'Clothing', name: 'Hooded sweatshirt', price: 129900, stock: 15, image: pic('st2', 600, 600), description: 'Sample product.', options: [{ name: 'Size', required: true, choices: [{ name: 'M', price: 0 }, { name: 'L', price: 0 }] }] },
      { category: 'Clothing', name: 'Baseball cap', price: 29900, stock: 25, image: pic('st3', 600, 600), description: 'Sample product.' },
      { category: 'Home', name: 'Ceramic mug', price: 34900, stock: 60, featured: true, image: pic('st4', 600, 600), description: 'Sample product.' },
      { category: 'Home', name: 'Scented candle', price: 39900, stock: 3, image: pic('st5', 600, 600), description: 'Sample product with low stock.' },
      { category: 'Home', name: 'Notebook set', price: 24900, stock: null, image: pic('st6', 600, 600), description: 'Sample product without stock counting.' },
    ],
    screens: [{ key: 'shop-home', name: 'Shop', title: 'Shop', widgets: [heading('Featured'), { type: 'products', props: { heading: '', sort: 'featured', limit: 8, layout: 'grid', columns: 4 } }] }],
  },
  {
    key: 'food-delivery', name: 'Food delivery (KK Shop)', description: 'Restaurants, menus, cart, cash-on-delivery checkout, order tracking and a restaurant staff login.',
    includes: ['8 demo restaurants with menus', 'Cuisines', 'A restaurant staff login', 'A "KK Shop home" page'],
    features: ['shop'], homeScreen: 'kk-home', models: [], screens: [], food: true,
  },
];
