'use strict';
/*
 * Сальдо — E3 "Not My Account".
 *
 * Vulnerability: Broken Object Level Authorization (IDOR / BOLA) — OWASP A01:2025.
 *   - The LIST endpoints are correctly scoped to the caller (you only list your own invoices).
 *   - The OBJECT endpoints (/app/invoice/:id and /api/invoice/:id) look the invoice up by id
 *     and return it WITHOUT checking that it belongs to the caller. That missing ownership
 *     check is the bug.
 *
 * Intended path:
 *   1. register → you are seeded with a few of your own invoices;
 *   2. one of them ("Корректировка") cites the Finance department's invoice in «основание»,
 *      leaking its non-sequential id;
 *   3. open that id — the server serves it even though it is not yours — and read the flag
 *      from the private «Внутреннее примечание» (memo).
 *
 * Anti-shortcut guards:
 *   - ids are random per boot (no sequential enumeration; the breadcrumb is the only pointer);
 *   - object endpoints require a valid session (authenticated, just not authorized) → no
 *     unauthenticated read shortcut;
 *   - the finance account has a random password surfaced nowhere → no login shortcut;
 *   - the flag sits only in the memo, which lists never include → you must open the object.
 */
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const data = require('./data');
const { authView, appView, invoiceView, invoiceSummaryView, stateView, FAVICON } = require('./views');

const PORT = process.env.PORT || 8080;
const ID_RE = /^[0-9a-f]{12}$/;

// --- sessions (random sid → login) --------------------------------------------
const sessions = new Map();
function startSession(res, login) {
  const sid = crypto.randomBytes(18).toString('hex');
  sessions.set(sid, login);
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax', maxAge: 2 * 3600 * 1000 });
}

const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

function currentUser(req) {
  const sid = req.cookies && req.cookies.sid;
  if (!sid) return null;
  const login = sessions.get(sid);
  return login ? data.users.get(login) : null;
}

app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(FAVICON));

// --- auth ---------------------------------------------------------------------
app.get('/', (req, res) => {
  if (currentUser(req)) return res.redirect('/app');
  const mode = req.query.mode === 'register' ? 'register' : 'login';
  res.send(authView({ mode }));
});

app.post('/register', (req, res) => {
  const login = String((req.body && req.body.login) || '').trim().toLowerCase();
  const display = String((req.body && req.body.display) || '').trim();
  const password = String((req.body && req.body.password) || '');
  if (!/^[a-z0-9._-]{3,32}$/.test(login) || password.length < 4) {
    return res.status(400).send(authView({ mode: 'register', login, display,
      error: 'Логин: 3–32 символа [a-z0-9._-]. Пароль: от 4 символов.' }));
  }
  if (data.users.has(login)) {
    return res.status(409).send(authView({ mode: 'register', login, display,
      error: 'Такой логин уже зарегистрирован.' }));
  }
  const u = data.addUser(login, display || login, password, 'client');
  data.seedFor(u);
  startSession(res, u.login);
  res.redirect('/app');
});

app.post('/login', (req, res) => {
  const login = String((req.body && req.body.login) || '').trim().toLowerCase();
  const password = String((req.body && req.body.password) || '');
  const u = data.users.get(login);
  if (!u || u.password !== password) {
    return res.status(401).send(authView({ mode: 'login', login, error: 'Неверный логин или пароль.' }));
  }
  startSession(res, u.login);
  res.redirect('/app');
});

app.get('/logout', (req, res) => {
  const sid = req.cookies && req.cookies.sid;
  if (sid) sessions.delete(sid);
  res.clearCookie('sid');
  res.redirect('/');
});

// --- gated area ---------------------------------------------------------------
function requireUser(req, res) {
  const u = currentUser(req);
  if (!u) { res.redirect('/?mode=login'); return null; }
  return u;
}

app.get('/app', (req, res) => {
  const u = requireUser(req, res);
  if (!u) return;
  res.send(appView({ user: u, invoices: data.invoicesOf(u.login), section: req.query.section }));
});

app.get('/app/invoice/:id/summary', (req, res) => {
  const u = requireUser(req, res);
  if (!u) return;
  const inv = ID_RE.test(req.params.id) ? data.invoices.get(req.params.id) : null;
  if (!inv) return res.status(404).send(stateView({ code: '404', title: 'Счёт не найден', text: 'Документ не зарегистрирован.', user: u }));
  res.send(invoiceSummaryView({ user: u, inv }));
});

// Object-level route. NOTE: looks up by id only — no `inv.owner === u.login` check (the BOLA).
app.get('/app/invoice/:id', (req, res) => {
  const u = requireUser(req, res);
  if (!u) return;
  const id = String(req.params.id || '');
  const inv = ID_RE.test(id) ? data.invoices.get(id) : null;
  if (!inv) {
    return res.status(404).send(stateView({
      code: '404', title: 'Счёт не найден',
      text: 'Документ с таким номером не зарегистрирован в системе.',
      ctaHref: '/app', ctaText: 'К списку счетов', user: u,
    }));
  }
  const relatedNumber = inv.related && data.invoices.get(inv.related)
    ? data.invoices.get(inv.related).number : null;
  res.send(invoiceView({ user: u, inv, relatedNumber }));
});

// --- JSON API (same ownership mistake) ----------------------------------------
function apiUser(req, res) {
  const u = currentUser(req);
  if (!u) { res.status(401).json({ error: 'unauthorized' }); return null; }
  return u;
}
function publicInvoice(inv) {
  return {
    id: inv.id, number: inv.number, owner: inv.owner, ownerName: inv.ownerName,
    counterparty: inv.counterparty, inn: inv.inn, amount: inv.amount, status: inv.status,
    issued: inv.issued, due: inv.due, subject: inv.subject,
    related: inv.related || null, memo: inv.memo, // memo returned on the object endpoint
  };
}

app.get('/api/invoices', (req, res) => {
  const u = apiUser(req, res);
  if (!u) return;
  // owner-scoped, and memo omitted from the list (lists don't carry the private note)
  const list = data.invoicesOf(u.login).map((i) => {
    const { memo, ...rest } = publicInvoice(i);
    return rest;
  });
  res.json({ invoices: list });
});

app.get('/api/invoice/:id/summary', (req, res) => {
  const u = apiUser(req, res);
  if (!u) return;
  const inv = ID_RE.test(req.params.id) ? data.invoices.get(req.params.id) : null;
  if (!inv) return res.status(404).json({ error: 'not_found' });
  const { memo, lines, ...summary } = publicInvoice(inv);
  res.json(summary);
});

app.get('/api/invoice/:id', (req, res) => {
  const u = apiUser(req, res);
  if (!u) return;
  const id = String(req.params.id || '');
  const inv = ID_RE.test(id) ? data.invoices.get(id) : null;
  if (!inv) return res.status(404).json({ error: 'not_found' });
  res.json(publicInvoice(inv)); // no ownership check — returns any invoice, memo included
});

app.use((req, res) => res.status(404).send(stateView({
  code: '404', title: 'Страница не найдена',
  text: 'Такого раздела в личном кабинете нет.',
  ctaHref: '/app', ctaText: 'К списку счетов', user: currentUser(req),
})));

app.listen(PORT, () => console.log(`Сальдо listening on :${PORT}`));
