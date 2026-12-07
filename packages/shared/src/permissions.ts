/**
 * Tab-level access. A super admin always has everything. Every other user has the list of tabs a super admin granted.
 * Managing users and master list definitions (fields) stay super-admin only and are not grantable.
 */
import type { Role } from './index';

export const PERMISSION_KEYS = [
  'content', 'media', 'master', 'submissions', 'analytics', 'orders', 'menu',
  'screens', 'approvals', 'push', 'restaurants', 'customers', 'records', 'bookings', 'services', 'products', 'storeOrders', 'forms', 'layout', 'theme', 'datasources', 'logs', 'settings',
] as const;
export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export interface PermissionInfo { label: string; description: string; group: 'content' | 'technical'; warning?: string }

export const PERMISSION_INFO: Record<PermissionKey, PermissionInfo> = {
  content: { label: 'Page content', description: 'Change text, images and carousel slides on existing pages, then publish', group: 'content' },
  orders: { label: 'Orders', description: 'See and process incoming orders', group: 'content' },
  menu: { label: 'Menu & prices', description: 'Edit dishes, prices and availability', group: 'content' },
  restaurants: { label: 'Restaurants & cuisines', description: 'Create restaurants, delivery areas, hours and cuisines', group: 'technical' },
  records: { label: 'Custom data', description: 'Add and edit the records of collections the super admin created (courses, listings, products ...)', group: 'content' },
  bookings: { label: 'Bookings', description: 'See and confirm incoming bookings, cancel or mark them done', group: 'content' },
  services: { label: 'Bookable services', description: 'Create services, their duration, price and weekly hours', group: 'technical' },
  products: { label: 'Store products', description: 'Add products, prices, pictures and stock', group: 'content' },
  storeOrders: { label: 'Store orders', description: 'See and process store orders, mark them packed, shipped or delivered', group: 'content' },
  customers: { label: 'Customers', description: 'See registered customers and their orders', group: 'technical' },
  analytics: { label: 'Analytics', description: 'See page views, taps and form results', group: 'content' },
  approvals: { label: 'Approvals', description: 'Review and approve publish requests', group: 'technical' },
  push: { label: 'Push notifications', description: 'Send notifications to the mobile app', group: 'technical', warning: 'Reaches every installed app' },
  media: { label: 'Media library', description: 'Upload, view and delete images', group: 'content' },
  master: { label: 'Master data', description: 'Add and edit records in master lists', group: 'content' },
  submissions: { label: 'Form submissions', description: 'View, update, export and delete form entries', group: 'content' },
  screens: { label: 'Screens & widgets', description: 'Edit screen content and publish', group: 'technical' },
  forms: { label: 'Form builder', description: 'Create forms and change their fields and validation', group: 'technical' },
  layout: { label: 'Header & footer', description: 'Website header, menu and footer', group: 'technical' },
  theme: { label: 'Theme & colors', description: 'App colors, spacing and fonts', group: 'technical' },
  datasources: { label: 'Data sources', description: 'Connect external APIs to widgets', group: 'technical', warning: 'Lets the server fetch any URL they enter' },
  logs: { label: 'Logs', description: 'View audit and error logs', group: 'technical' },
  settings: { label: 'Site settings', description: 'Site name, home screen, width, log retention', group: 'technical' },
};

/** Used when a user has no explicit list: admins do content work, editors edit screen content. */
export const defaultPermissions = (role: Role | string): PermissionKey[] =>
  role === 'super_admin' ? [...PERMISSION_KEYS] : role === 'editor' ? ['screens'] : role === 'restaurant' ? ['orders', 'menu'] : ['content', 'media', 'master', 'submissions'];

export function sanitizePermissions(input: unknown): PermissionKey[] {
  const arr = Array.isArray(input) ? input : [];
  return PERMISSION_KEYS.filter((k) => arr.includes(k));
}

/** stored: JSON string from the database, an array, or null/undefined (= role defaults). */
export function effectivePermissions(role: Role | string, stored: unknown): PermissionKey[] {
  if (role === 'super_admin') return [...PERMISSION_KEYS];
  if (stored == null || stored === '') return defaultPermissions(role);
  try { return sanitizePermissions(typeof stored === 'string' ? JSON.parse(stored) : stored); } catch { return defaultPermissions(role); }
}
