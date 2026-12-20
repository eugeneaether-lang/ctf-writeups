import { NextResponse } from 'next/server';
import { sign, COOKIE } from '@/lib/session';

// Self-service corporate login: any (previously unseen) login is accepted and gets the
// "сотрудник" (user) role. The administrator role is NEVER issued through this flow — so a
// player cannot obtain an admin session, and cannot forge one (cookies are HMAC-signed).
//
// Redirects use a RELATIVE Location on purpose: the Node standalone server reports its bound
// HOSTNAME (0.0.0.0) in request.url, so building an absolute URL from it would bounce browsers
// to http://0.0.0.0:3000. A relative Location also keeps this off the open-redirect list —
// `next` is further constrained to the internal /dashboard area.
function redirect(location, cookie) {
  const res = new NextResponse(null, { status: 303, headers: { Location: location } });
  if (cookie) res.cookies.set(cookie.name, cookie.value, cookie.opts);
  return res;
}

export async function POST(req) {
  const form = await req.formData();
  const login = String(form.get('login') || '').trim().toLowerCase();
  const password = String(form.get('password') || '');
  let next = String(form.get('next') || '/dashboard');
  if (!next.startsWith('/dashboard')) next = '/dashboard'; // internal area only

  if (!/^[a-z0-9._-]{2,32}$/.test(login) || password.length < 4) {
    return redirect(`/login?error=1&next=${encodeURIComponent(next)}`);
  }

  const token = await sign({ sub: login, role: 'user', iat: Math.floor(Date.now() / 1000) });
  return redirect(next, {
    name: COOKIE,
    value: token,
    opts: { httpOnly: true, sameSite: 'lax', path: '/', maxAge: 7200 },
  });
}
