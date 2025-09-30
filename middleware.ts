// middleware.ts
import type { NextRequest } from 'next/server';
import { NextResponse } from 'next/server';

const AUTH_COOKIE = process.env.SESSION_COOKIE_NAME_AUTH || 'auth';
const ROLE_COOKIE = process.env.SESSION_COOKIE_NAME_ROLE || 'role';

function landingFor(role?: string) {
  if (role === 'admin') return '/admin';
  if (role === 'landlord') return '/landlord';
  return '/dashboard'; // default student
}

export function middleware(req: NextRequest) {
  const { pathname } = req.nextUrl;

  // Skip Next internals, static files, and API routes
  if (
    pathname.startsWith('/_next') ||
    pathname.startsWith('/api') ||
    pathname.startsWith('/favicon') ||
    pathname.match(/\.(png|jpg|jpeg|gif|svg|ico|css|js|txt|map|woff2?)$/)
  ) {
    return NextResponse.next();
  }

  const auth = req.cookies.get(AUTH_COOKIE)?.value === 'true';
  const role = req.cookies.get(ROLE_COOKIE)?.value as 'student' | 'landlord' | 'admin' | undefined;

  // Public routes
  const isPublic =
    pathname === '/' ||
    pathname === '/login' ||
    pathname === '/register' ||
    pathname.startsWith('/forgot-password') ||
    pathname.startsWith('/reset-password');

  // Guard private sections for guests
  const isStudentArea = pathname.startsWith('/dashboard');
  const isLandlordArea = pathname.startsWith('/landlord');
  const isAdminArea = pathname.startsWith('/admin');

  if (!auth && (isStudentArea || isLandlordArea || isAdminArea)) {
    const url = req.nextUrl.clone();
    url.pathname = '/login';
    return NextResponse.redirect(url);
  }

  // Authenticated users hitting public auth pages → send to their landing
  if (auth && isPublic) {
    const url = req.nextUrl.clone();
    url.pathname = landingFor(role);
    return NextResponse.redirect(url);
  }

  // Role-mismatch guards (prevents e.g. students opening /landlord)
  if (auth) {
    if (isAdminArea && role !== 'admin') {
      const url = req.nextUrl.clone();
      url.pathname = landingFor(role);
      return NextResponse.redirect(url);
    }
    if (isLandlordArea && role !== 'landlord') {
      const url = req.nextUrl.clone();
      url.pathname = landingFor(role);
      return NextResponse.redirect(url);
    }
    // If you want admins/landlords blocked from /dashboard (student area), keep this:
    if (isStudentArea && role !== 'student') {
      const url = req.nextUrl.clone();
      url.pathname = landingFor(role);
      return NextResponse.redirect(url);
    }
  }

  return NextResponse.next();
}

export const config = {
  matcher: [
    '/',
    '/login',
    '/register',
    '/forgot-password',
    '/reset-password',
    '/dashboard/:path*',
    '/admin/:path*',
    '/landlord/:path*',
    // ⚠️ Generally you do NOT want to include '/api/:path*' here unless you have a specific reason.
    // '/api/:path*',
  ],
};
