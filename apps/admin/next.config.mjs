const ADMIN = (process.env.NEXT_PUBLIC_ADMIN_PATH || 'cms-admin').replace(/^\/+|\/+$/g, '');

/** @type {import('next').NextConfig} */
export default {
  transpilePackages: ['@cms/shared'],
  images: { unoptimized: true },
  poweredByHeader: false,
  async headers() {
    return [
      {
        source: '/:path*',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          { key: 'Permissions-Policy', value: 'camera=(), microphone=(), geolocation=()' },
        ],
      },
      {
        // the dashboard must not be framed (clickjacking) or cached
        source: `/${ADMIN}/:path*`,
        headers: [
          { key: 'X-Frame-Options', value: 'DENY' },
          { key: 'Cache-Control', value: 'no-store' },
        ],
      },
    ];
  },
};
