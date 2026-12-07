import type { FeatureKey } from './features';
import type { PermissionKey } from './permissions';
/**
 * A module is a self-contained kind of functionality (food ordering, a data collection, bookings ...).
 * Everything the core needs to know about one lives here: which switch controls it, which dashboard tabs it
 * adds, which widgets it provides and which website page names it uses. The core derives its lists from this,
 * so adding a module means adding an entry here plus its own code, not editing core files.
 */
export interface ModuleDef {
  /** Also the feature switch that turns it on or off. */
  key: FeatureKey;
  label: string;
  description: string;
  /** Dashboard tabs (permissions) that only exist while the module is on. */
  tabs: PermissionKey[];
  /** Widget types it provides. They disappear from pages while the module is off. */
  widgets: string[];
  /** First segments of website addresses the module owns. A CMS screen cannot use these keys. */
  reservedScreenKeys: string[];
}
export const MODULES: ModuleDef[] = [
  {
    key: 'shop', label: 'Food ordering', description: 'Restaurants, menus, cart, checkout and orders.',
    tabs: ['orders', 'menu', 'restaurants', 'customers'], widgets: ['restaurants', 'cuisines'],
    reservedScreenKeys: ['restaurants', 'restaurant', 'cart', 'checkout', 'orders', 'account', 'login', 'search'],
  },
  {
    key: 'records', label: 'Custom data', description: 'Collections the super admin defines (courses, listings, products ...) with pages and lists built from them.',
    tabs: ['records'], widgets: ['dataList'], reservedScreenKeys: ['d'],
  },
  {
    key: 'bookings', label: 'Bookings', description: 'Services with weekly hours; customers pick a slot, staff confirm.',
    tabs: ['bookings', 'services'], widgets: ['bookableServices'], reservedScreenKeys: ['book', 'my-bookings'],
  },
  {
    key: 'store', label: 'Online store', description: 'Products, cart, checkout and orders.',
    tabs: ['products', 'storeOrders'], widgets: ['products'], reservedScreenKeys: ['store'],
  },
];
/** Page names used by the platform itself. */
export const CORE_RESERVED_SCREEN_KEYS = ['preview', 'api', 'uploads', '_next', 'admin-app'];
export const RESERVED_SCREEN_KEYS: string[] = [...CORE_RESERVED_SCREEN_KEYS, ...MODULES.flatMap((m) => m.reservedScreenKeys)];
/** dashboard tab -> the module switch that controls it */
export const MODULE_TAB_FEATURE: Partial<Record<string, FeatureKey>> = Object.fromEntries(MODULES.flatMap((m) => m.tabs.map((t) => [t, m.key])));
/** widget type -> the module switch that controls it */
export const WIDGET_FEATURE: Record<string, FeatureKey> = Object.fromEntries(MODULES.flatMap((m) => m.widgets.map((w) => [w, m.key])));
