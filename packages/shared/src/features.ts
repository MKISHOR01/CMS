/**
 * Optional features a super admin can switch on/off, and the integrations (keys, servers, addresses) they need.
 * Both lists drive the "Features & keys" screen, so adding an entry here is enough to show it there.
 */

import { MODULE_TAB_FEATURE } from './modules';
export const FEATURE_KEYS = [
  'scheduling', 'languages', 'approvals', 'previewLinks', 'forms', 'formNotifications',
  'masterData', 'dataSources', 'analytics', 'push', 'twoFactor', 'passwordReset', 'animations', 'shop', 'records', 'bookings', 'accounts', 'store',
] as const;
export type FeatureKey = (typeof FEATURE_KEYS)[number];
export type FeatureFlags = Record<FeatureKey, boolean>;

/** Everything on except approvals (it changes how people publish, so it is opt-in). */
export const DEFAULT_FEATURES: FeatureFlags = {
  scheduling: true, languages: true, approvals: false, previewLinks: true, forms: true, formNotifications: true,
  masterData: true, dataSources: true, analytics: true, push: true, twoFactor: true, passwordReset: true, animations: true, shop: true, records: true, bookings: true, accounts: true, store: true,
};

export type IntegrationKey = 'email' | 'storage' | 'push' | 'urls' | 'sms';

export interface IntegrationField {
  name: string; label: string;
  type: 'text' | 'number' | 'password' | 'select' | 'boolean';
  /** Encrypted at rest and never sent back to the browser. */
  secret?: boolean;
  options?: string[];
  help?: string; placeholder?: string;
  /** Server environment variable used when nothing is saved here. */
  env?: string;
  /** Built-in value used when neither is set. Counts as "not configured" for feature checks. */
  default?: string | number | boolean;
}
export interface IntegrationInfo { label: string; description: string; fields: IntegrationField[] }

export const INTEGRATIONS: Record<IntegrationKey, IntegrationInfo> = {
  email: {
    label: 'Email (SMTP)', description: 'Sends password resets, form notifications and approval messages.',
    fields: [
      { name: 'host', label: 'SMTP server', type: 'text', env: 'SMTP_HOST', placeholder: 'smtp.example.com' },
      { name: 'port', label: 'Port', type: 'number', env: 'SMTP_PORT', default: 587, help: '587 (STARTTLS) or 465 (SSL)' },
      { name: 'user', label: 'Username', type: 'text', env: 'SMTP_USER' },
      { name: 'password', label: 'Password', type: 'password', secret: true, env: 'SMTP_PASS' },
      { name: 'from', label: 'Send from', type: 'text', env: 'MAIL_FROM', default: 'CMS <no-reply@localhost>', placeholder: 'My Site <no-reply@example.com>' },
    ],
  },
  storage: {
    label: 'Image storage', description: 'Where uploaded images are kept. Local disk works for one server; S3-compatible storage (AWS S3, Cloudflare R2, MinIO) suits production and CDNs.',
    fields: [
      { name: 'driver', label: 'Store images in', type: 'select', options: ['local', 's3'], env: 'STORAGE_DRIVER', default: 'local' },
      { name: 'bucket', label: 'Bucket', type: 'text', env: 'S3_BUCKET' },
      { name: 'region', label: 'Region', type: 'text', env: 'S3_REGION', default: 'auto', help: 'Use "auto" for Cloudflare R2' },
      { name: 'endpoint', label: 'Endpoint (not needed for AWS S3)', type: 'text', env: 'S3_ENDPOINT', placeholder: 'https://<account>.r2.cloudflarestorage.com' },
      { name: 'accessKeyId', label: 'Access key ID', type: 'text', env: 'S3_ACCESS_KEY_ID' },
      { name: 'secretAccessKey', label: 'Secret access key', type: 'password', secret: true, env: 'S3_SECRET_ACCESS_KEY' },
      { name: 'publicUrl', label: 'Public address of the files (CDN or bucket URL)', type: 'text', env: 'S3_PUBLIC_URL', placeholder: 'https://cdn.example.com' },
      { name: 'prefix', label: 'Folder inside the bucket', type: 'text', env: 'S3_PREFIX', default: 'uploads/' },
      { name: 'forcePathStyle', label: 'Path-style addressing (MinIO)', type: 'boolean', env: 'S3_FORCE_PATH_STYLE', default: false },
    ],
  },
  sms: {
    label: 'SMS gateway (login codes)', description: 'Sends the one-time login code to customers. Works with any provider that accepts an HTTP request (MSG91, Twilio, Fast2SMS, ...).',
    fields: [
      { name: 'url', label: 'Gateway address', type: 'text', env: 'SMS_URL', placeholder: 'https://api.provider.com/send' },
      { name: 'authHeaderName', label: 'Authorization header name', type: 'text', env: 'SMS_AUTH_HEADER_NAME', default: 'Authorization' },
      { name: 'authHeaderValue', label: 'Authorization header value', type: 'password', secret: true, env: 'SMS_AUTH_HEADER_VALUE', help: 'For example: Bearer <your key>. Stored encrypted.' },
      { name: 'bodyTemplate', label: 'Request body', type: 'text', env: 'SMS_BODY', default: '{"to":"{phone}","message":"{message}"}', help: '{phone} and {message} are filled in. Sent as JSON.' },
    ],
  },
  push: {
    label: 'Push notifications (Expo)', description: 'Delivers notifications to the mobile app through Expo.',
    fields: [
      { name: 'expoAccessToken', label: 'Expo access token', type: 'password', secret: true, env: 'EXPO_ACCESS_TOKEN', help: 'Optional. Needed only if you turned on "Enhanced Security for Push Notifications" in your Expo account.' },
    ],
  },
  urls: {
    label: 'Site addresses', description: 'Used in emails and preview links, and as the base of uploaded image links.',
    fields: [
      { name: 'webUrl', label: 'Public website', type: 'text', env: 'WEB_URL', default: 'http://localhost:3000', placeholder: 'https://www.example.com' },
      { name: 'adminUrl', label: 'Dashboard address', type: 'text', env: 'ADMIN_URL', default: 'http://localhost:3000/cms-admin', placeholder: 'https://www.example.com/your-secret-path' },
      { name: 'publicBaseUrl', label: 'API public address', type: 'text', env: 'PUBLIC_BASE_URL', default: 'http://localhost:4000', placeholder: 'https://api.example.com' },
    ],
  },
};

export interface FeatureNeed { integration: IntegrationKey; field: string; reason: string; /** false = works without it, but worse */ required: boolean }
export interface FeatureInfo { label: string; description: string; group: 'Modules' | 'Content' | 'Forms & data' | 'Mobile & reach' | 'Sign-in'; needs: FeatureNeed[]; note?: string }

export const FEATURES: Record<FeatureKey, FeatureInfo> = {
  animations: { label: 'Animations', description: 'Entrance, hover, scroll and carousel animations on the website and in the app. Tune them in Animations.', group: 'Content', needs: [], note: 'Turning it off removes all motion. Sections simply appear. Your settings are kept.' },
  shop: { label: 'KK Shop (ordering)', description: 'Restaurants, menus, cart, checkout and orders on the website and in the app.', group: 'Modules', needs: [{ integration: 'sms', field: 'url', reason: 'so customers can receive their login code by SMS (in development the code appears in Logs)', required: true }], note: 'Turning it off hides the shop pages and stops new orders. Restaurants, menus and past orders are kept.' },
  records: { label: 'Custom data', description: 'Collections you define yourself (courses, listings, products, events ...) with list and detail pages on the website and in the app.', group: 'Modules', needs: [], note: 'Turning it off hides the tab, the public data pages and the list sections. Records are kept.' },
  bookings: { label: 'Bookings', description: 'Appointments, classes, tables or rentals: services with weekly hours, bookable slots, and a list for your team to confirm.', group: 'Modules', needs: [{ integration: 'sms', field: 'url', reason: 'so customers can receive their login code', required: false }], note: 'Turning it off hides the tab and the booking pages. Existing bookings are kept.' },
  accounts: { label: 'Visitor accounts', description: 'Lets visitors sign in with their phone number and a one-time code. Used by Bookings, Food ordering and other modules.', group: 'Sign-in', needs: [{ integration: 'sms', field: 'url', reason: 'to send the login code (without it, codes only appear in Logs during development)', required: false }], note: 'Turning it off stops visitor sign-in on the website and in the mobile app. Browsing still works; ordering and booking need sign-in.' },
  store: { label: 'Online store', description: 'Products, cart, checkout and orders for any kind of goods (clothes, gifts, groceries ...). Cash on delivery now; payment gateways can be added later.', group: 'Modules', needs: [{ integration: 'sms', field: 'url', reason: 'so customers can receive their login code', required: false }], note: 'Turning it off hides the tabs, the store pages and the product sections. Products and orders are kept.' },
  scheduling: { label: 'Scheduled content', description: 'Sections can appear and disappear on set dates.', group: 'Content', needs: [], note: 'Turning it off shows every section regardless of its dates. The dates are kept.' },
  languages: { label: 'Multiple languages', description: 'Translate pages and show a language switcher. Choose the languages in Settings.', group: 'Content', needs: [], note: 'Turning it off serves only the main language. Translations are kept.' },
  approvals: { label: 'Approval before publishing', description: 'People without the Approvals tab send a request; a reviewer approves it.', group: 'Content', needs: [{ integration: 'email', field: 'host', reason: 'to email reviewers and writers about requests and decisions', required: false }] },
  previewLinks: { label: 'Draft preview links', description: 'Private, expiring links to unpublished pages.', group: 'Content', needs: [{ integration: 'urls', field: 'webUrl', reason: 'so the link points at your real website', required: true }] },
  dataSources: { label: 'Data sources', description: 'Fill carousels, lists and grids from an external API or a master list.', group: 'Forms & data', needs: [], note: 'Turning it off stops widgets from loading live data. They show the items typed into them.' },
  forms: { label: 'Forms and entries', description: 'Build forms, collect and manage submissions.', group: 'Forms & data', needs: [], note: 'Turning it off hides forms from the site and rejects submissions. Saved entries are kept.' },
  formNotifications: { label: 'Form email and webhook alerts', description: 'Email the team or call another system when a form is submitted.', group: 'Forms & data', needs: [{ integration: 'email', field: 'host', reason: 'to send the email alerts (webhooks work without it)', required: false }] },
  masterData: { label: 'Master data', description: 'Reusable lists such as countries or categories.', group: 'Forms & data', needs: [], note: 'Turning it off hides the tab and the public lists. Forms that already use a list keep working.' },
  analytics: { label: 'Analytics', description: 'Anonymous page views, taps and form results.', group: 'Mobile & reach', needs: [] },
  push: { label: 'Push notifications', description: 'Send messages to the mobile app.', group: 'Mobile & reach', needs: [{ integration: 'push', field: 'expoAccessToken', reason: 'only if you turned on enhanced push security at Expo', required: false }] },
  twoFactor: { label: 'Two-step sign in', description: 'Let people protect their account with an authenticator app.', group: 'Sign-in', needs: [], note: 'Turning it off stops new setups. People who already use it must keep entering their code.' },
  passwordReset: { label: 'Password reset by email', description: 'A "Forgot your password?" link on the sign-in page.', group: 'Sign-in', needs: [{ integration: 'email', field: 'host', reason: 'to send the reset link', required: true }] },
};

/** Which dashboard tab belongs to which switchable feature (tabs without an entry are always available). */
export const TAB_FEATURE: Partial<Record<string, FeatureKey>> = {
  ...MODULE_TAB_FEATURE,
  master: 'masterData', submissions: 'forms', forms: 'forms', analytics: 'analytics', push: 'push', approvals: 'approvals', datasources: 'dataSources',
};
