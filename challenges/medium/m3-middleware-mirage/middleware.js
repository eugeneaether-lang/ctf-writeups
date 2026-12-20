// Perimeter guard for «Рубеж».
//
// This middleware is the ONLY thing standing between an anonymous request and the admin
// console — the page itself does no auth (a very common real-world pattern). Which is exactly
// why CVE-2025-29927 is fatal here: the internal `x-middleware-subrequest` header makes
// Next.js (<=15.2.2) skip middleware execution altogether, so the guard below never runs and
// /dashboard/admin renders straight to the attacker.
//
// Pinned vulnerable version: next@15.2.2 (see package.json / Dockerfile). Do NOT bump to
// 15.2.3+ — the fix would neutralise the intended solve.
import { NextResponse } from 'next/server';
import { verify, COOKIE } from './lib/session';

export async function middleware(req) {
  const { pathname } = req.nextUrl;

  const token = req.cookies.get(COOKIE)?.value;
  const session = token ? await verify(token) : null;

  // must be signed in to see any dashboard route
  if (!session) {
    const url = new URL('/login', req.url);
    url.searchParams.set('next', pathname);
    return NextResponse.redirect(url);
  }

  // admin console additionally requires the administrator role
  if (pathname.startsWith('/dashboard/admin') && session.role !== 'admin') {
    const url = new URL('/dashboard', req.url);
    url.searchParams.set('denied', '1');
    return NextResponse.redirect(url);
  }

  return NextResponse.next();
}

export const config = {
  matcher: ['/dashboard/:path*'],
};
