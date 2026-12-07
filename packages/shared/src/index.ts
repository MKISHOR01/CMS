/**
 * Single source of truth for the screen/widget contract.
 * Used by the API (validation/roles), the admin (form generation + preview)
 * and the mobile app (type-only import).
 * To add a widget: add its type here, then follow docs/ADDING_A_WIDGET.md.
 */

/** `restaurant` = a restaurant's own staff: they only see their restaurant's orders and menu. */
export const ROLES = ['super_admin', 'admin', 'editor', 'restaurant'] as const;
export type Role = (typeof ROLES)[number];

export const WIDGET_TYPES = [
  'banner', 'carousel', 'text', 'image', 'button', 'grid', 'list', 'spacer', 'divider',
  'hero', 'cta', 'mediaText', 'features', 'testimonials', 'faq', 'stats', 'pricing',
  'gallery', 'cardRail', 'video', 'embed', 'alert', 'chips', 'form', 'lottie', 'restaurants', 'cuisines', 'dataList', 'bookableServices', 'products',
] as const;
export type WidgetType = (typeof WIDGET_TYPES)[number];

export type Breakpoint = 'mobile' | 'tablet' | 'desktop';
/** Breakpoint widths (px): mobile < 768 <= tablet < 1100 <= desktop */
export const BREAKPOINTS = { tablet: 768, desktop: 1100 };
export const breakpointFor = (width: number): Breakpoint =>
  width >= BREAKPOINTS.desktop ? 'desktop' : width >= BREAKPOINTS.tablet ? 'tablet' : 'mobile';

export interface ResponsiveRule { visible?: boolean; columns?: number; height?: number }
export type Responsive = Partial<Record<Breakpoint, ResponsiveRule>>;

export interface WidgetStyle {
  backgroundColor?: string;
  textColor?: string;
  padding?: number;
  margin?: number;
  borderRadius?: number;
  height?: number;
  /** Web: break out of the page container and span the full viewport width. Mobile: ignore page padding. */
  fullBleed?: boolean;
  /** Web: max width in px (centered). */
  maxWidth?: number;
  /** Animation overrides for this section (see animations.ts). */
  animation?: import('./animations').WidgetAnimation;
}

export type ActionType = 'none' | 'navigate' | 'link';

/** Item used by carousel / grid / list. Filled from props.items or from a data source. */
export interface WidgetItem {
  title?: string; subtitle?: string; image?: string;
  actionType?: ActionType; actionValue?: string;
}

export interface WidgetDto {
  id: string;
  screenId?: string;
  type: WidgetType;
  name?: string | null;
  order: number;
  visible: boolean;
  props: Record<string, any>;
  style: WidgetStyle;
  responsive: Responsive;
  dataSourceId?: string | null;
  /** ISO UTC. Shown from startAt until endAt. */
  startAt?: string | null;
  endAt?: string | null;
  /** { lang: { ...content props } } */
  translations?: Record<string, Record<string, any>>;
}

export interface PublicWidget {
  id: string; type: WidgetType;
  props: Record<string, any>; style: WidgetStyle; responsive: Responsive;
}
export interface PublicScreen {
  key: string; name: string; title: string; version: number;
  background?: string | null; widgets: PublicWidget[];
}

export interface Theme {
  primary: string; secondary: string; background: string; surface: string;
  text: string; mutedText: string; danger: string;
  radius: number; spacing: number; fontFamily: string;
}
export const DEFAULT_THEME: Theme = {
  primary: '#4f46e5', secondary: '#0ea5e9', background: '#f8fafc', surface: '#ffffff',
  text: '#0f172a', mutedText: '#64748b', danger: '#dc2626',
  radius: 12, spacing: 12, fontFamily: 'System',
};

export interface LogSettings {
  pageSize: number; retentionDays: number; minLevel: 'debug' | 'info' | 'warn' | 'error'; logRequests: boolean;
}
export const DEFAULT_LOG_SETTINGS: LogSettings = {
  pageSize: 20, retentionDays: 30, minLevel: 'info', logRequests: false,
};
export const LOG_LEVELS = ['debug', 'info', 'warn', 'error'] as const;

export interface SiteSettings {
  siteName: string; homeScreenKey: string;
  /** 'full' = fill the whole browser width, 'contained' = centered column of maxWidth px */
  contentWidth: 'full' | 'contained'; maxWidth: number; pagePadding: number;
  /** Language codes offered to visitors. The first listed must equal defaultLanguage. */
  languages: string[]; defaultLanguage: string;
}
export const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English', hi: 'हिन्दी', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', it: 'Italiano', ar: 'العربية',
  bn: 'বাংলা', ta: 'தமிழ்', te: 'తెలుగు', mr: 'मराठी', gu: 'ગુજરાતી', kn: 'ಕನ್ನಡ', ml: 'മലയാളം', ur: 'اردو',
  zh: '中文', ja: '日本語', ko: '한국어', ru: 'Русский', tr: 'Türkçe', id: 'Bahasa Indonesia', nl: 'Nederlands',
};
export const RTL_LANGUAGES = ['ar', 'ur', 'he', 'fa'];
export const DEFAULT_SITE: SiteSettings = {
  siteName: 'My Site', homeScreenKey: 'home', contentWidth: 'full', maxWidth: 1200, pagePadding: 16,
  languages: ['en'], defaultLanguage: 'en',
};

/* ---------- Website header / footer ---------- */
export interface LinkItem { label: string; actionType?: ActionType; actionValue?: string }
export interface HeaderSettings {
  enabled: boolean; logo?: string; logoHeight: number; showSiteName: boolean;
  /** auto = screens marked "show in navigation"; custom = the links below */
  menuSource: 'auto' | 'custom'; links: LinkItem[];
  ctaLabel?: string; ctaActionType?: ActionType; ctaActionValue?: string;
  sticky: boolean; layout: 'space-between' | 'center' | 'left';
  backgroundColor?: string; textColor?: string; height: number; border: boolean;
}
export interface FooterSettings {
  enabled: boolean; text: string;
  /** {year} and {siteName} are replaced */
  copyright: string;
  columns: { title: string; links: LinkItem[] }[];
  social: LinkItem[];
  align: 'left' | 'center'; backgroundColor?: string; textColor?: string;
}
export interface LayoutSettings { header: HeaderSettings; footer: FooterSettings }
export const DEFAULT_LAYOUT: LayoutSettings = {
  header: {
    enabled: true, logoHeight: 32, showSiteName: true, menuSource: 'auto', links: [], sticky: false,
    layout: 'space-between', height: 56, border: true,
  },
  footer: { enabled: true, text: '', copyright: '© {year} {siteName}', columns: [], social: [], align: 'left' },
};

import type { FeatureFlags } from './features';
import type { AnimationSettings } from './animations';

export interface PublicConfig {
  layout: LayoutSettings;
  /** Which optional features are on, so clients skip calls to features that are off. */
  features: FeatureFlags;
  /** Site-wide animation defaults. Ignored when features.animations is off. */
  animations: AnimationSettings;
  theme: Theme;
  site: SiteSettings;
  screens: { key: string; name: string; icon?: string | null }[];
}

/* ---------- Widget catalog: drives admin forms & defaults ---------- */
export type FieldType = 'text' | 'textarea' | 'number' | 'color' | 'image' | 'boolean' | 'select' | 'list' | 'form' | 'model';
export interface FieldDef {
  name: string; label: string; type: FieldType;
  options?: string[]; itemFields?: FieldDef[]; help?: string;
  /** Name of a sibling action-type field. This field then becomes: hidden (none), screen picker (navigate) or URL input (link). */
  typeField?: string;
}
export interface WidgetCatalogEntry {
  label: string; description: string; supportsData: boolean;
  fields: FieldDef[]; defaults: Record<string, any>;
}

const actionTypes = ['none', 'navigate', 'link'];
const itemFields: FieldDef[] = [
  { name: 'title', label: 'Title', type: 'text' },
  { name: 'subtitle', label: 'Subtitle', type: 'text' },
  { name: 'image', label: 'Image', type: 'image' },
  { name: 'actionType', label: 'On tap', type: 'select', options: ['none', 'navigate', 'link'] },
  { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
];
const dataMapping: FieldDef[] = [
  { name: 'titleKey', label: 'Data: title field', type: 'text', help: 'Field name in the API response, used when a data source is attached' },
  { name: 'subtitleKey', label: 'Data: subtitle field', type: 'text' },
  { name: 'imageKey', label: 'Data: image field', type: 'text' },
];

export const WIDGET_CATALOG: Record<WidgetType, WidgetCatalogEntry> = {
  banner: {
    label: 'Banner', description: 'Single hero banner with image, text and button', supportsData: false,
    fields: [
      { name: 'image', label: 'Image', type: 'image' },
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'subtitle', label: 'Subtitle', type: 'text' },
      { name: 'buttonLabel', label: 'Button label', type: 'text' },
      { name: 'actionType', label: 'On tap', type: 'select', options: ['none', 'navigate', 'link'] },
      { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
    ],
    defaults: { title: 'New banner', subtitle: '', image: '', buttonLabel: '', actionType: 'none', actionValue: '' },
  },
  carousel: {
    label: 'Carousel', description: 'Swipeable slides with optional autoplay', supportsData: true,
    fields: [
      { name: 'autoplay', label: 'Autoplay', type: 'boolean' },
      { name: 'intervalMs', label: 'Interval (ms)', type: 'number' },
      { name: 'showDots', label: 'Show dots', type: 'boolean' },
      { name: 'items', label: 'Slides', type: 'list', itemFields },
      ...dataMapping,
    ],
    defaults: { autoplay: true, intervalMs: 4000, showDots: true, items: [{ title: 'Slide 1', image: '', actionType: 'none' }] },
  },
  text: {
    label: 'Text', description: 'Heading or paragraph', supportsData: false,
    fields: [
      { name: 'text', label: 'Text', type: 'textarea' },
      { name: 'variant', label: 'Variant', type: 'select', options: ['heading', 'subheading', 'body', 'caption'] },
      { name: 'align', label: 'Align', type: 'select', options: ['left', 'center', 'right'] },
    ],
    defaults: { text: 'Hello', variant: 'body', align: 'left' },
  },
  image: {
    label: 'Image', description: 'Single image', supportsData: false,
    fields: [
      { name: 'src', label: 'Image', type: 'image' },
      { name: 'fit', label: 'Fit', type: 'select', options: ['cover', 'contain'] },
      { name: 'actionType', label: 'On tap', type: 'select', options: ['none', 'navigate', 'link'] },
      { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
    ],
    defaults: { src: '', fit: 'cover', actionType: 'none' },
  },
  button: {
    label: 'Button', description: 'Call to action button', supportsData: false,
    fields: [
      { name: 'label', label: 'Label', type: 'text' },
      { name: 'variant', label: 'Variant', type: 'select', options: ['primary', 'secondary', 'outline'] },
      { name: 'actionType', label: 'On tap', type: 'select', options: ['none', 'navigate', 'link'] },
      { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
    ],
    defaults: { label: 'Button', variant: 'primary', actionType: 'none' },
  },
  grid: {
    label: 'Grid', description: 'Responsive grid of cards', supportsData: true,
    fields: [
      { name: 'columns', label: 'Columns', type: 'number' },
      { name: 'items', label: 'Items', type: 'list', itemFields },
      ...dataMapping,
    ],
    defaults: { columns: 2, items: [{ title: 'Item 1' }, { title: 'Item 2' }] },
  },
  list: {
    label: 'List', description: 'Vertical list of rows', supportsData: true,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'items', label: 'Rows', type: 'list', itemFields },
      ...dataMapping,
    ],
    defaults: { heading: 'List', items: [{ title: 'Row 1' }, { title: 'Row 2' }] },
  },
  spacer: {
    label: 'Spacer', description: 'Empty vertical space', supportsData: false,
    fields: [{ name: 'height', label: 'Height', type: 'number' }], defaults: { height: 16 },
  },
  divider: {
    label: 'Divider', description: 'Horizontal line', supportsData: false, fields: [], defaults: {},
  },
  hero: {
    label: 'Hero', description: 'Large intro section with background image, overlay and two buttons', supportsData: false,
    fields: [
      { name: 'image', label: 'Background image', type: 'image' },
      { name: 'overlay', label: 'Dark overlay (0-90)', type: 'number' },
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'subtitle', label: 'Subtitle', type: 'textarea' },
      { name: 'align', label: 'Align', type: 'select', options: ['left', 'center', 'right'] },
      { name: 'buttonLabel', label: 'Button 1 label', type: 'text' },
      { name: 'actionType', label: 'Button 1 on tap', type: 'select', options: actionTypes },
      { name: 'actionValue', label: 'Button 1 screen key or URL', type: 'text', typeField: 'actionType' },
      { name: 'button2Label', label: 'Button 2 label', type: 'text' },
      { name: 'action2Type', label: 'Button 2 on tap', type: 'select', options: actionTypes },
      { name: 'action2Value', label: 'Button 2 screen key or URL', type: 'text', typeField: 'action2Type' },
    ],
    defaults: { title: 'Big headline', subtitle: 'Supporting text', overlay: 40, align: 'center', buttonLabel: 'Get started', actionType: 'none' },
  },
  cta: {
    label: 'Call to action', description: 'Highlighted strip with a message and button', supportsData: false,
    fields: [
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'text', label: 'Text', type: 'textarea' },
      { name: 'buttonLabel', label: 'Button label', type: 'text' },
      { name: 'actionType', label: 'On tap', type: 'select', options: actionTypes },
      { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
    ],
    defaults: { title: 'Ready to start?', text: 'Join us today.', buttonLabel: 'Sign up', actionType: 'none' },
  },
  mediaText: {
    label: 'Image + text', description: 'Image beside text (stacks on small screens)', supportsData: false,
    fields: [
      { name: 'image', label: 'Image', type: 'image' },
      { name: 'imagePosition', label: 'Image position', type: 'select', options: ['left', 'right'] },
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'text', label: 'Text', type: 'textarea' },
      { name: 'buttonLabel', label: 'Button label', type: 'text' },
      { name: 'actionType', label: 'On tap', type: 'select', options: actionTypes },
      { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
    ],
    defaults: { title: 'About us', text: 'Tell your story here.', imagePosition: 'left', actionType: 'none' },
  },
  features: {
    label: 'Features', description: 'Icon, title and text boxes in columns', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'columns', label: 'Columns', type: 'number' },
      { name: 'items', label: 'Features', type: 'list', itemFields: [
        { name: 'icon', label: 'Icon (emoji)', type: 'text' },
        { name: 'title', label: 'Title', type: 'text' },
        { name: 'subtitle', label: 'Text', type: 'textarea' },
      ] },
    ],
    defaults: { heading: 'Why choose us', columns: 3, items: [
      { icon: '🚀', title: 'Fast', subtitle: 'Quick to set up.' },
      { icon: '🔒', title: 'Secure', subtitle: 'Built with care.' },
      { icon: '🎨', title: 'Flexible', subtitle: 'Fully customizable.' } ] },
  },
  testimonials: {
    label: 'Testimonials', description: 'Customer quotes', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'columns', label: 'Columns', type: 'number' },
      { name: 'items', label: 'Quotes', type: 'list', itemFields: [
        { name: 'quote', label: 'Quote', type: 'textarea' },
        { name: 'author', label: 'Author', type: 'text' },
        { name: 'role', label: 'Role / company', type: 'text' },
        { name: 'avatar', label: 'Photo', type: 'image' },
      ] },
    ],
    defaults: { heading: 'What people say', columns: 2, items: [{ quote: 'Great product!', author: 'Jane Doe', role: 'CEO' }] },
  },
  faq: {
    label: 'FAQ', description: 'Expandable questions and answers', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'items', label: 'Questions', type: 'list', itemFields: [
        { name: 'question', label: 'Question', type: 'text' },
        { name: 'answer', label: 'Answer', type: 'textarea' },
      ] },
    ],
    defaults: { heading: 'Frequently asked questions', items: [{ question: 'How does it work?', answer: 'Answer here.' }] },
  },
  stats: {
    label: 'Stats', description: 'Big numbers with labels', supportsData: false,
    fields: [
      { name: 'columns', label: 'Columns', type: 'number' },
      { name: 'items', label: 'Stats', type: 'list', itemFields: [
        { name: 'value', label: 'Value', type: 'text' },
        { name: 'label', label: 'Label', type: 'text' },
      ] },
    ],
    defaults: { columns: 3, items: [{ value: '10k+', label: 'Users' }, { value: '99%', label: 'Uptime' }, { value: '24/7', label: 'Support' }] },
  },
  pricing: {
    label: 'Pricing', description: 'Plan cards with feature list and button', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'columns', label: 'Columns', type: 'number' },
      { name: 'items', label: 'Plans', type: 'list', itemFields: [
        { name: 'title', label: 'Plan name', type: 'text' },
        { name: 'price', label: 'Price', type: 'text' },
        { name: 'period', label: 'Period (e.g. /month)', type: 'text' },
        { name: 'features', label: 'Features (one per line)', type: 'textarea' },
        { name: 'buttonLabel', label: 'Button label', type: 'text' },
        { name: 'actionType', label: 'On tap', type: 'select', options: actionTypes },
        { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
        { name: 'highlight', label: 'Highlight this plan', type: 'boolean' },
      ] },
    ],
    defaults: { heading: 'Pricing', columns: 3, items: [
      { title: 'Basic', price: '$9', period: '/month', features: 'Feature A\nFeature B', buttonLabel: 'Choose', actionType: 'none' },
      { title: 'Pro', price: '$29', period: '/month', features: 'Everything in Basic\nFeature C', buttonLabel: 'Choose', actionType: 'none', highlight: true } ] },
  },
  gallery: {
    label: 'Gallery', description: 'Grid of images', supportsData: true,
    fields: [
      { name: 'columns', label: 'Columns', type: 'number' },
      { name: 'imageHeight', label: 'Image height (px)', type: 'number' },
      { name: 'items', label: 'Images', type: 'list', itemFields },
      ...dataMapping,
    ],
    defaults: { columns: 3, imageHeight: 160, items: [{ title: 'Image 1' }, { title: 'Image 2' }, { title: 'Image 3' }] },
  },
  cardRail: {
    label: 'Card rail', description: 'Horizontally scrolling cards', supportsData: true,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'cardWidth', label: 'Card width (px)', type: 'number' },
      { name: 'items', label: 'Cards', type: 'list', itemFields },
      ...dataMapping,
    ],
    defaults: { heading: 'Popular', cardWidth: 220, items: [{ title: 'Card 1' }, { title: 'Card 2' }, { title: 'Card 3' }] },
  },
  video: {
    label: 'Video', description: 'YouTube, Vimeo or direct video file', supportsData: false,
    fields: [
      { name: 'url', label: 'Video URL (YouTube, Vimeo or .mp4)', type: 'text' },
      { name: 'poster', label: 'Poster image (used on mobile app)', type: 'image' },
      { name: 'aspect', label: 'Aspect ratio', type: 'select', options: ['16:9', '4:3', '1:1'] },
    ],
    defaults: { url: '', aspect: '16:9' },
  },
  embed: {
    label: 'Embed (map, form, page)', description: 'Embed another web page by URL, e.g. a Google Maps embed link', supportsData: false,
    fields: [
      { name: 'url', label: 'Embed URL (https)', type: 'text' },
      { name: 'height', label: 'Height (px)', type: 'number' },
      { name: 'label', label: 'Mobile app button label', type: 'text' },
    ],
    defaults: { url: '', height: 360, label: 'Open' },
  },
  alert: {
    label: 'Alert', description: 'Notice bar: info, success, warning or error', supportsData: false,
    fields: [
      { name: 'variant', label: 'Type', type: 'select', options: ['info', 'success', 'warning', 'error'] },
      { name: 'title', label: 'Title', type: 'text' },
      { name: 'text', label: 'Text', type: 'textarea' },
    ],
    defaults: { variant: 'info', title: 'Notice', text: 'Message goes here.' },
  },
  form: {
    label: 'Form', description: 'A form built in Forms (contact, signup, survey). Submissions are saved to the database', supportsData: false,
    fields: [
      { name: 'formKey', label: 'Form', type: 'form', help: 'Create and configure forms in the Forms section' },
      { name: 'heading', label: 'Heading (optional)', type: 'text' },
      { name: 'description', label: 'Intro text (optional)', type: 'textarea' },
    ],
    defaults: { formKey: '', heading: '', description: '' },
  },
  restaurants: {
    label: 'Restaurants (shop)', description: 'A list of restaurants from the shop, filled in automatically', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'sort', label: 'Order', type: 'select', options: ['rating', 'fastest', 'cheapest', 'newest'] },
      { name: 'cuisine', label: 'Only this cuisine (optional)', type: 'text' },
      { name: 'vegOnly', label: 'Pure vegetarian only', type: 'boolean' },
      { name: 'limit', label: 'How many', type: 'number' },
      { name: 'layout', label: 'Layout', type: 'select', options: ['grid', 'rail'] },
      { name: 'columns', label: 'Columns', type: 'number' },
    ],
    defaults: { heading: 'Restaurants near you', sort: 'rating', vegOnly: false, limit: 8, layout: 'grid', columns: 4 },
  },
  products: {
    label: 'Products (store)', description: 'A grid of products from the store, filled in automatically', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'category', label: 'Only this category (optional, its address name)', type: 'text' },
      { name: 'sort', label: 'Order', type: 'select', options: ['featured', 'newest', 'price_asc', 'price_desc'] },
      { name: 'limit', label: 'How many', type: 'number' },
      { name: 'layout', label: 'Layout', type: 'select', options: ['grid', 'rail'] },
      { name: 'columns', label: 'Columns', type: 'number' },
    ],
    defaults: { heading: 'Our products', category: '', sort: 'featured', limit: 8, layout: 'grid', columns: 4 },
  },
  bookableServices: {
    label: 'Bookable services', description: 'Cards for the services people can book. Each opens its own booking page', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'limit', label: 'How many', type: 'number' },
      { name: 'layout', label: 'Layout', type: 'select', options: ['grid', 'rail'] },
      { name: 'columns', label: 'Columns', type: 'number' },
    ],
    defaults: { heading: 'Book a service', limit: 8, layout: 'grid', columns: 3 },
  },
  dataList: {
    label: 'Data list (custom collection)', description: 'Cards from one of your custom collections (courses, listings, products ...). Each card opens its own page', supportsData: false,
    fields: [
      { name: 'heading', label: 'Heading', type: 'text' },
      { name: 'model', label: 'Collection', type: 'model', help: 'Create collections in Custom data' },
      { name: 'sort', label: 'Order', type: 'select', options: ['manual', 'newest', 'title'] },
      { name: 'limit', label: 'How many', type: 'number' },
      { name: 'layout', label: 'Layout', type: 'select', options: ['grid', 'rail'] },
      { name: 'columns', label: 'Columns', type: 'number' },
    ],
    defaults: { heading: '', model: '', sort: 'manual', limit: 6, layout: 'grid', columns: 3 },
  },
  cuisines: {
    label: 'Cuisines (shop)', description: 'Round pictures of cuisines ("What\'s on your mind?") that open the restaurant list', supportsData: false,
    fields: [{ name: 'heading', label: 'Heading', type: 'text' }, { name: 'limit', label: 'How many', type: 'number' }],
    defaults: { heading: "What's on your mind?", limit: 12 },
  },
  lottie: {
    label: 'Animated illustration (Lottie)', description: 'A Lottie animation from a .json address (lottiefiles.com, or any https link)', supportsData: false,
    fields: [
      { name: 'url', label: 'Animation address (https://….json)', type: 'text', help: 'Download a free animation as JSON from lottiefiles.com, host it, and paste the link' },
      { name: 'loop', label: 'Repeat', type: 'boolean' },
      { name: 'autoplay', label: 'Start automatically', type: 'boolean' },
      { name: 'speed', label: 'Speed (1 = normal)', type: 'number' },
      { name: 'label', label: 'Description for screen readers', type: 'text' },
    ],
    defaults: { url: '', loop: true, autoplay: true, speed: 1, label: '' },
  },
  chips: {
    label: 'Chips / tags', description: 'Row of pill buttons, e.g. categories', supportsData: false,
    fields: [
      { name: 'align', label: 'Align', type: 'select', options: ['left', 'center', 'right'] },
      { name: 'items', label: 'Chips', type: 'list', itemFields: [
        { name: 'title', label: 'Label', type: 'text' },
        { name: 'actionType', label: 'On tap', type: 'select', options: actionTypes },
        { name: 'actionValue', label: 'Screen key or URL', type: 'text', typeField: 'actionType' },
      ] },
    ],
    defaults: { align: 'left', items: [{ title: 'Tag 1' }, { title: 'Tag 2' }] },
  },
};

export const STYLE_FIELDS: FieldDef[] = [
  { name: 'backgroundColor', label: 'Background', type: 'color' },
  { name: 'textColor', label: 'Text color', type: 'color' },
  { name: 'padding', label: 'Padding', type: 'number' },
  { name: 'margin', label: 'Margin', type: 'number' },
  { name: 'borderRadius', label: 'Corner radius', type: 'number' },
  { name: 'height', label: 'Height', type: 'number' },
  { name: 'fullBleed', label: 'Full width (edge to edge)', type: 'boolean' },
  { name: 'maxWidth', label: 'Max width (web, px)', type: 'number' },
];

/** Resolve whether a widget is visible for a breakpoint. */
export const isVisibleAt = (r: Responsive | undefined, bp: Breakpoint) => r?.[bp]?.visible !== false;

export * from './forms';
export * from './permissions';
export * from './content';
export * from './features';
export * from './animations';
export * from './shop';
export * from './modules';
export * from './records';
export * from './bookings';
export * from './store';
