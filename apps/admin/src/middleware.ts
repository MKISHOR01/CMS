import { NextRequest, NextResponse } from 'next/server';

const ADMIN = (process.env.NEXT_PUBLIC_ADMIN_PATH || 'cms-admin').replace(/^\/+|\/+$/g, '');

/**
 * The admin lives in app/admin-app but is only reachable at /<ADMIN_PATH>.
 * Direct hits to /admin-app return 404 so the real folder name is not a second entrance.
 */
export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;
  if (pathname === `/${ADMIN}` || pathname.startsWith(`/${ADMIN}/`)) {
    const url = req.nextUrl.clone();
    url.pathname = '/admin-app' + pathname.slice(ADMIN.length + 1);
    return NextResponse.rewrite(url);
  }
  if (pathname === '/admin-app' || pathname.startsWith('/admin-app/')) {
    return new NextResponse('Not found', { status: 404 });
  }
  return NextResponse.next();
}

export const config = { matcher: ['/((?!_next/|favicon.ico).*)'] };
