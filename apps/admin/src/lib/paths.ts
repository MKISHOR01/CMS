/** Secret URL prefix of the admin dashboard. Set NEXT_PUBLIC_ADMIN_PATH (build time). Never linked from the public site. */
export const ADMIN_PATH = (process.env.NEXT_PUBLIC_ADMIN_PATH || 'cms-admin').replace(/^\/+|\/+$/g, '');
export const ADMIN_BASE = `/${ADMIN_PATH}`;
export const adminHref = (p = '') => `${ADMIN_BASE}${p === '/' ? '' : p}`;
