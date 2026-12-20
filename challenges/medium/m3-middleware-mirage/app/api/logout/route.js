import { NextResponse } from 'next/server';
import { COOKIE } from '@/lib/session';

// Relative Location (see the note in api/session/route.js on the standalone HOSTNAME).
function clear() {
  const res = new NextResponse(null, { status: 303, headers: { Location: '/login' } });
  res.cookies.set(COOKIE, '', { path: '/', maxAge: 0 });
  return res;
}
export async function GET() { return clear(); }
export async function POST() { return clear(); }
