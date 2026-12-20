'use strict';
/*
 * Ковчег — E1 "Token of Trust".
 *
 * The session is a JWT signed HS256 with a WEAK, dictionary-crackable secret (the vuln).
 * Players lift their user token, crack the secret offline, forge role:"admin", and read the
 * flag from the admin console.
 *
 * Anti-cheat guards:
 *   - verify pins algorithms:['HS256']  -> alg:none and RS256/HS256 confusion are rejected.
 *   - the admin account has a strong random password -> you cannot just log in as admin.
 *   - the flag lives behind role==='admin', checked from the *verified* token only.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const jwt = require('jsonwebtoken');
const { authView, appView, adminView, stateView, FAVICON, NOTES } = require('./views');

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

// The intentionally weak signing secret. A common password that sits deep in standard wordlists
// (e.g. rockyou.txt) — pure guessing of "secret123"/"changeme" fails, but a dictionary attack
// (hashcat -m 16500 / jwt-cracker) cracks it in seconds. Do NOT "strengthen" it.
const SECRET = 'sunshine1';

// --- tiny in-memory user store -------------------------------------------------
const users = new Map();
function addUser(name, password, role) { users.set(name, { name, password, role }); }
// admin is unreachable by login: random 24-byte password, never surfaced anywhere.
addUser('admin', crypto.randomBytes(24).toString('hex'), 'admin');

// Display roster for the admin console (looks like a real catalog of accounts).
const ROSTER = [
  { id: 'КВ-U-0001', login: 'admin', role: 'admin', created: '2026-01-08' },
  { id: 'КВ-U-0007', login: 'm.kavaleuskaya', role: 'user', created: '2026-02-14' },
  { id: 'КВ-U-0031', login: 's.bogdanov', role: 'user', created: '2026-04-02' },
  { id: 'КВ-U-0064', login: 'demo', role: 'user', created: '2026-05-20' },
];

function issue(user) {
  return jwt.sign({ sub: user.name, role: user.role }, SECRET, { algorithm: 'HS256', expiresIn: '2h' });
}
function verify(token) {
  try { return jwt.verify(token, SECRET, { algorithms: ['HS256'] }); }
  catch (_) { return null; }
}
function setSession(res, token) {
  res.cookie('token', token, { httpOnly: false, sameSite: 'lax', maxAge: 2 * 3600 * 1000 });
}

// --- per-user notebooks (in-memory; entirely orthogonal to the JWT/role solve) -----
// Notes are per session subject (claims.sub). User-entered content is stored as plain text and
// rendered ESCAPED by the view; only the hand-written seed keeps trusted HTML. Nothing here
// reads FLAG or role, so making these features real adds no path to the flag.
const TAG_SET = new Set(['быт', 'рецепты', 'работа', 'идеи', 'цитаты', 'календарь', 'техника']);
const ID_RE = /^[a-z0-9]{1,16}$/i;
const MAX_NOTES = 200;

function seedNotes() {
  return NOTES.map((n, i) => ({
    id: 's' + (i + 1),
    title: n.t, tags: n.tags.slice(), pinned: !!n.pinned,
    state: i === 5 ? 'archived' : 'active',   // one note starts archived so «Архив» isn't empty
    date: n.d, time: n.time, code: n.c,
    trusted: true, html: n.b, preview: n.p, text: null,
  }));
}
const books = new Map();  // username -> notes[]
function notebook(name) {
  if (!books.has(name)) books.set(name, seedNotes());
  return books.get(name);
}
function counts(notes) {
  const active = notes.filter((n) => n.state === 'active');
  const tagCounts = {};
  for (const n of active) for (const t of n.tags) tagCounts[t] = (tagCounts[t] || 0) + 1;
  return {
    all: active.length,
    pinned: active.filter((n) => n.pinned).length,
    archived: notes.filter((n) => n.state === 'archived').length,
    trashed: notes.filter((n) => n.state === 'trashed').length,
    tagCounts,
  };
}
function filterNotes(notes, view, tag) {
  if (view === 'archived') return notes.filter((n) => n.state === 'archived');
  if (view === 'trashed') return notes.filter((n) => n.state === 'trashed');
  const active = notes.filter((n) => n.state === 'active');
  if (view === 'pinned') return active.filter((n) => n.pinned);
  if (view === 'tag' && tag) return active.filter((n) => n.tags.includes(tag));
  return active;
}
function newId() { return 'u' + crypto.randomBytes(5).toString('hex'); }
function cleanTitle(s) { return String(s || '').replace(/\s+/g, ' ').trim().slice(0, 120) || 'Без темы'; }
function cleanBody(s) { return String(s || '').slice(0, 8000); }
// Rebuild a safe "return to this view" querystring from the submitted `from` field.
function backOf(req) {
  const p = new URLSearchParams(String((req.body && req.body.from) || 'view=all'));
  const view = p.get('view');
  if (view === 'tag' && TAG_SET.has(p.get('tag'))) return 'view=tag&tag=' + encodeURIComponent(p.get('tag'));
  return 'view=' + (['pinned', 'archived', 'trashed'].includes(view) ? view : 'all');
}

// --- app -----------------------------------------------------------------------
const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
app.use(express.json({ limit: '16kb' }));
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(FAVICON));

// current session (verified) or null
function session(req) {
  const t = req.cookies && req.cookies.token;
  if (!t) return null;
  const claims = verify(t);
  if (!claims) return null;
  return { name: claims.sub, role: claims.role || 'user', token: t };
}

app.get('/', (req, res) => {
  if (session(req)) return res.redirect('/app');
  const mode = req.query.mode === 'register' ? 'register' : 'login';
  res.send(authView({ mode }));
});

app.post('/register', (req, res) => {
  const username = String((req.body && req.body.username) || '').trim();
  const password = String((req.body && req.body.password) || '');
  if (!/^[\wа-яёА-ЯЁ.\-]{1,40}$/u.test(username) || password.length < 4) {
    return res.status(400).send(authView({ mode: 'register', username, error: 'Проверьте логин и пароль (пароль от 4 символов).' }));
  }
  if (users.has(username)) {
    return res.status(409).send(authView({ mode: 'register', username, error: 'Такой логин уже занят.' }));
  }
  addUser(username, password, 'user');
  setSession(res, issue(users.get(username)));
  res.redirect('/app');
});

app.post('/login', (req, res) => {
  const username = String((req.body && req.body.username) || '').trim();
  const password = String((req.body && req.body.password) || '');
  const u = users.get(username);
  if (!u || u.password !== password) {
    return res.status(401).send(authView({ mode: 'login', username, error: 'Неверный логин или пароль.' }));
  }
  setSession(res, issue(u));
  res.redirect('/app');
});

app.get('/app', (req, res) => {
  const s = session(req);
  if (!s) return res.redirect('/?mode=login');
  const notes = notebook(s.name);
  let view = String(req.query.view || 'all');
  if (!['all', 'pinned', 'archived', 'trashed', 'tag'].includes(view)) view = 'all';
  const tag = view === 'tag' && TAG_SET.has(String(req.query.tag)) ? String(req.query.tag) : null;
  if (view === 'tag' && !tag) view = 'all';
  const c = counts(notes);
  let editNote = null;
  if (req.query.edit && ID_RE.test(String(req.query.edit))) {
    editNote = notes.find((n) => n.id === String(req.query.edit) && n.state !== 'trashed') || null;
  }
  res.send(appView({
    user: { name: s.name, role: s.role }, token: s.token,
    notes: filterNotes(notes, view, tag), view, tag,
    selId: req.query.note && ID_RE.test(String(req.query.note)) ? String(req.query.note) : null,
    editNote, noteLimit: notes.length >= MAX_NOTES ? MAX_NOTES : null,
    counts: { all: c.all, pinned: c.pinned, archived: c.archived, trashed: c.trashed },
    tagCounts: c.tagCounts,
  }));
});

// Create a note (in-memory, per user). Body is stored as plain text, rendered escaped.
app.post('/app/notes', (req, res) => {
  const s = session(req);
  if (!s) return res.redirect('/?mode=login');
  const notes = notebook(s.name);
  if (notes.length < MAX_NOTES) {
    const tag = TAG_SET.has(String(req.body.tag)) ? String(req.body.tag) : 'идеи';
    const d = new Date();
    const pad = (x) => String(x).padStart(2, '0');
    notes.unshift({
      id: newId(), title: cleanTitle(req.body.title), tags: [tag], pinned: false, state: 'active',
      date: `${pad(d.getDate())}.${pad(d.getMonth() + 1)}.${d.getFullYear()}`,
      time: `${pad(d.getHours())}:${pad(d.getMinutes())}`,
      code: `КВ-${d.getFullYear()}-${crypto.randomBytes(2).toString('hex')}`,
      trusted: false, html: null, preview: null, text: cleanBody(req.body.body),
    });
  }
  res.redirect('/app?' + backOf(req));
});

app.post('/app/notes/:id/edit', (req, res) => {
  const s = session(req);
  if (!s) return res.redirect('/?mode=login');
  const n = ID_RE.test(req.params.id) ? notebook(s.name).find((x) => x.id === req.params.id) : null;
  if (n) { n.title = cleanTitle(req.body.title); n.text = cleanBody(req.body.body); n.trusted = false; n.html = null; n.preview = null; }
  res.redirect('/app?' + backOf(req) + (n ? '&note=' + encodeURIComponent(n.id) : ''));
});

app.post('/app/notes/:id/action', (req, res) => {
  const s = session(req);
  if (!s) return res.redirect('/?mode=login');
  const list = notebook(s.name);
  const n = ID_RE.test(req.params.id) ? list.find((x) => x.id === req.params.id) : null;
  if (n) {
    const op = String(req.body.do || '');
    if (op === 'pin') n.pinned = !n.pinned;
    else if (op === 'archive') { n.state = 'archived'; n.pinned = false; }
    else if (op === 'trash') n.state = 'trashed';
    else if (op === 'restore') n.state = 'active';
    else if (op === 'delete' && n.state === 'trashed') { const i = list.indexOf(n); if (i >= 0) list.splice(i, 1); }
  }
  res.redirect('/app?' + backOf(req));
});

app.get('/admin', (req, res) => {
  const s = session(req);
  if (!s) return res.redirect('/?mode=login');
  if (s.role !== 'admin') {
    return res.status(403).send(stateView({
      code: '403', isErr: true, title: 'Резервные копии',
      text: 'Резервные копии доступны только администратору. Ваша учётная запись — личный аккаунт.',
      ctaHref: '/app', ctaText: 'К заметкам',
    }));
  }
  const viewer = { id: 'КВ-U-1024', login: s.name, role: s.role, created: 'текущая сессия' };
  const roster = ROSTER.some((r) => r.login === s.name) ? ROSTER : [...ROSTER, viewer];
  res.send(adminView({ user: { name: s.name, role: s.role }, users: roster, flag: currentFlag() }));
});

app.get('/logout', (_req, res) => { res.clearCookie('token'); res.redirect('/'); });

app.use((_req, res) => res.status(404).send(stateView({
  code: '404', title: 'Запись не найдена',
  text: 'Такой страницы нет. Возможно, заметку удалили или ссылка устарела.',
  ctaHref: '/app', ctaText: 'К заметкам',
})));

app.listen(PORT, () => console.log(`Ковчег listening on :${PORT}`));
