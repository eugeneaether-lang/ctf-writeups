'use strict';
/*
 * Проводник — E4 "Trust the Redirect".
 *
 * Vulnerability: unvalidated redirect (CWE-601) via a validator/consumer mismatch.
 *   The SSO returns you to `next` after login and ATTACHES a service ticket to that target.
 *   The ticket is bound to an audience (`aud`) derived from the redirect destination, so a
 *   ticket minted for the public app is useless at the privileged console.
 *
 *   The allowlist validates the RAW first path segment of `next` (must be a public service),
 *   but the ticket audience and the actual redirect are computed from the NORMALIZED URL.
 *   `next=/app/../console` passes the check (raw first segment is "app") yet normalizes to
 *   `/console` — so the portal mints a `console`-scoped ticket and delivers it to the console.
 *
 * Intended path:
 *   1. log in with next=/app  → land on /app with an `aud:app` ticket (can't open /console);
 *   2. notice /console needs a console-scoped ticket the login flow never offers;
 *   3. log in with next=/app/../console → the portal issues an `aud:console` ticket to
 *      /console → the console prints the flag.
 *
 * Anti-shortcut guards:
 *   - tickets are HMAC-signed (random per-boot secret) and short-lived → no forging;
 *   - audience binding → an app ticket replayed at /console is rejected;
 *   - `next=/console` is rejected by the allowlist (segment not public) → you must abuse the
 *     normalization gap; there is no place the flag leaks without a console-audience ticket.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { loginView, appView, serviceView, consoleView, forbiddenView, stateView, FAVICON } = require('./views');

const PORT = process.env.PORT || 8080;

// The flag is read per request: from /run/cyberflag.env once the platform has pushed a new one
// into this running container (docker cp), otherwise from $FLAG.
// /run is a volume (the rootfs is read-only), so a file left there by an earlier container would
// outrank this boot's $FLAG — clear it once at startup.
const FLAG_FILE = '/run/cyberflag.env';
try { fs.rmSync(FLAG_FILE, { force: true }); } catch (_) { /* best effort */ }
function currentFlag() {
  try {
    const m = /^FLAG=(.*)$/m.exec(fs.readFileSync(FLAG_FILE, 'utf8'));
    if (m && m[1].trim()) return m[1].trim();
  } catch (_) { /* no pushed flag yet */ }
  return (process.env.FLAG || 'FLAG_NOT_CONFIGURED').trim();
}
const SECRET = crypto.randomBytes(32); // ticket signing key, regenerated each boot
const BASE = 'http://portal.internal'; // fixed base for path normalization only
const TTL = 300; // ticket lifetime, seconds

// Public services the portal is allowed to return you to. The console is NOT here.
const PUBLIC = new Set(['app', 'profile', 'files']);

// --- tickets ------------------------------------------------------------------
const b64u = (b) => Buffer.from(b).toString('base64url');
function mintTicket(sub, aud) {
  const body = b64u(JSON.stringify({ sub, aud, exp: Math.floor(Date.now() / 1000) + TTL }));
  const sig = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  return `${body}.${sig}`;
}
function readTicket(t) {
  if (!t || typeof t !== 'string' || t.indexOf('.') < 0) return null;
  const [body, sig] = t.split('.');
  const want = crypto.createHmac('sha256', SECRET).update(body).digest('base64url');
  if (sig.length !== want.length || !crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(want))) return null;
  let p;
  try { p = JSON.parse(Buffer.from(body, 'base64url').toString('utf8')); } catch (_) { return null; }
  if (!p || typeof p.exp !== 'number' || p.exp < Math.floor(Date.now() / 1000)) return null;
  return p;
}

/**
 * Decide where to send the user after login and which audience the ticket gets.
 * THE BUG: the allowlist inspects the raw first segment, but `dest`/`aud` come from the
 * normalized URL — a crafted `next` makes the two disagree.
 */
function resolveNext(raw) {
  let next = typeof raw === 'string' && raw ? raw : '/app';
  if (!next.startsWith('/') || next.startsWith('//')) next = '/app'; // must be a local path
  const rawSeg = next.split(/[/?#]/)[1] || ''; // naive: first segment of the RAW string
  if (!PUBLIC.has(rawSeg)) next = '/app'; // "only public services"
  const url = new URL(next, BASE); // normalizes: /app/../console -> /console
  const aud = url.pathname.split('/')[1] || 'app';
  return { dest: url.pathname + url.search, aud };
}

// --- tiny user store ----------------------------------------------------------
const users = new Map();
function upsertUser(login, password) {
  const u = users.get(login);
  if (u) return u.password === password ? u : null;
  const nu = { login, password };
  users.set(login, nu);
  return nu;
}

// --- app ----------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

function safeNextParam(req) {
  // only used to re-thread ?next through the login form; never trusted for redirects
  const n = req.query.next;
  return typeof n === 'string' ? n : '/app';
}

app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(FAVICON));

app.get('/', (req, res) => res.send(loginView({ next: safeNextParam(req) })));

app.post('/login', (req, res) => {
  const login = String((req.body && req.body.login) || '').trim().toLowerCase();
  const password = String((req.body && req.body.password) || '');
  const next = String((req.body && req.body.next) || '/app');
  if (!/^[a-z0-9._-]{2,32}$/.test(login) || password.length < 4) {
    return res.status(400).send(loginView({ next, error: 'Логин: 2–32 символа [a-z0-9._-]. Пароль: от 4 символов.' }));
  }
  const u = upsertUser(login, password);
  if (!u) return res.status(401).send(loginView({ next, error: 'Неверный пароль для этого логина.' }));

  const { dest, aud } = resolveNext(next);
  const ticket = mintTicket(u.login, aud);
  const sep = dest.includes('?') ? '&' : '?';
  res.redirect(`${dest}${sep}ticket=${encodeURIComponent(ticket)}`);
});

app.get('/logout', (_req, res) => { res.clearCookie('tk'); res.redirect('/'); });

function ticketFrom(req, res) {
  // accept a fresh ticket from the redirect (?ticket=) and remember it in a cookie
  if (typeof req.query.ticket === 'string') {
    const p = readTicket(req.query.ticket);
    if (p) { res.cookie('tk', req.query.ticket, { httpOnly: true, sameSite: 'lax', maxAge: TTL * 1000 }); return p; }
  }
  return readTicket(req.cookies && req.cookies.tk);
}

app.get('/app', (req, res) => {
  const p = ticketFrom(req, res);
  if (!p) return res.redirect('/?next=/app');
  if (req.query.view === 'desktop') {
    return res.send(serviceView({ service: 'app', user: p.sub, aud: p.aud }));
  }
  res.send(appView({ user: p.sub, aud: p.aud, services: [...PUBLIC] }));
});

for (const service of ['profile', 'files']) {
  app.get('/' + service, (req, res) => {
    const p = ticketFrom(req, res);
    if (!p || p.aud !== service) return res.redirect('/?next=/' + service);
    res.send(serviceView({ service, user: p.sub, aud: p.aud }));
  });
}

// The privileged console. Requires a ticket whose audience is exactly "console".
app.get('/console', (req, res) => {
  const p = ticketFrom(req, res);
  if (!p) return res.redirect('/?next=/app');
  if (p.aud !== 'console') {
    return res.status(403).send(forbiddenView({ user: p.sub, aud: p.aud }));
  }
  res.send(consoleView({ user: p.sub, flag: currentFlag() }));
});

app.use((_req, res) => res.status(404).send(stateView({
  code: '404', title: 'Маршрут не найден',
  text: 'Проводник не знает такого адреса. Проверьте ссылку.',
  ctaHref: '/', ctaText: 'На страницу входа',
})));

app.listen(PORT, () => console.log(`Проводник listening on :${PORT}`));
