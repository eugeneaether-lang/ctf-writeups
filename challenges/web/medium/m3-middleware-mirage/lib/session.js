// Signed session tokens. Uses the Web Crypto API so the exact same code runs in the Edge
// middleware runtime and in Node server components/route handlers.
//
// Token format:  base64url(JSON(payload)) + "." + base64url(HMAC-SHA256(body))
// The signing secret is generated at build time (see Dockerfile) and shared by both runtimes,
// so a session cookie cannot be forged by a player — the only way past the /dashboard/admin
// gate is to skip the middleware entirely (CVE-2025-29927), not to mint an admin cookie.

const SECRET = process.env.SESSION_SECRET || 'dev-insecure-session-secret';
const enc = new TextEncoder();

function b64urlFromBytes(bytes) {
  let s = '';
  const arr = new Uint8Array(bytes);
  for (let i = 0; i < arr.length; i++) s += String.fromCharCode(arr[i]);
  return btoa(s).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
function bytesFromB64url(str) {
  const s = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  const bin = atob(s);
  const out = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) out[i] = bin.charCodeAt(i);
  return out;
}

async function hmacKey() {
  return crypto.subtle.importKey('raw', enc.encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function sign(payload) {
  const body = b64urlFromBytes(enc.encode(JSON.stringify(payload)));
  const key = await hmacKey();
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(body));
  return `${body}.${b64urlFromBytes(sig)}`;
}

export async function verify(token) {
  if (!token || typeof token !== 'string' || token.indexOf('.') < 0) return null;
  const [body, sig] = token.split('.');
  if (!body || !sig) return null;
  try {
    const key = await hmacKey();
    const ok = await crypto.subtle.verify('HMAC', key, bytesFromB64url(sig), enc.encode(body));
    if (!ok) return null;
    return JSON.parse(new TextDecoder().decode(bytesFromB64url(body)));
  } catch (_) {
    return null;
  }
}

export const COOKIE = 'rub_session';
