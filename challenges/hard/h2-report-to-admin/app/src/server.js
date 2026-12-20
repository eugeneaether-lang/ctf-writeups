'use strict';
/*
 * Обращеніе — H2 "Report to Admin".
 *
 * Vulnerability: Stored XSS executed in a privileged moderator's browser (OWASP A05:2025).
 *   - A ticket's BODY is rendered into the page unescaped (the single injection sink). Title and
 *     comments are escaped.
 *   - "Пожаловаться" asks the moderator bot (headless Chromium, see ../bot) to open that ticket.
 *     The bot carries the moderator session, so the injected script runs as the moderator.
 *
 * The flag is moderator-only. It is NOT in document.cookie (the moderator's flag cookie is
 * HttpOnly) — it is rendered in the DOM of the moderator-only page /panel. A CSP blocks external
 * exfiltration (and the network has no egress), so the intended solve reads /panel same-origin
 * and writes the flag back onto the attacker's own ticket as a comment.
 *
 * Flag handling: the app is the single source of truth. currentFlag() reads /run/cyberflag.env
 * (a rotated flag the platform pushes) or $FLAG. /panel is gated by the moderator session, so an
 * ordinary visitor cannot read it; FLAG never appears on any public page.
 */
const crypto = require('crypto');
const fs = require('fs');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const views = require('./views');

const PORT = process.env.PORT || 8080;
// The moderator session is a per-instance random secret generated at boot and kept in memory —
// never a committed constant (that would let anyone set sid=<known> and read /panel directly).
// The bot receives it per visit over the internal network; attackers never see it.
const MOD_SESSION = crypto.randomBytes(24).toString('hex');
const BOT_URL = process.env.BOT_URL || 'http://bot:3000/visit';
const BOT_SECRET = process.env.BOT_SECRET || 'dev-bot-secret';
const SELF_ORIGIN = process.env.SELF_ORIGIN || 'http://app:8080';
const ID_RE = /^[0-9a-f]{12}$/;

const CSP = [
  "default-src 'self'",
  "script-src 'self' 'unsafe-inline'",
  "style-src 'self' 'unsafe-inline'",
  "img-src 'self' data:",
  "connect-src 'self'",
  "base-uri 'none'",
  "object-src 'none'",
  "frame-ancestors 'none'",
].join('; ');

function currentFlag() {
  try {
    const m = /^FLAG=(.*)$/m.exec(fs.readFileSync('/run/cyberflag.env', 'utf8'));
    if (m && m[1].trim()) return m[1].trim();
  } catch (_) { /* no rotated flag */ }
  return (process.env.FLAG || 'FLAG_NOT_CONFIGURED').trim();
}

// --- in-memory state (per-team instance; stateful) ----------------------------
const tickets = new Map();   // id -> {id, owner, title, body, comments:[], reported}
function newId() { return crypto.randomBytes(6).toString('hex'); }

function ensureSid(req, res) {
  let sid = req.cookies && req.cookies.sid;
  if (!sid) {
    sid = crypto.randomBytes(18).toString('hex');
    res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax', maxAge: 6 * 3600 * 1000 });
  }
  // The moderator session is a 48-char random secret (unguessable), so there is nothing to guard
  // against here — and reassigning it would demote the real moderator bot to an anonymous user.
  return sid;
}
const isModerator = (sid) => sid === MOD_SESSION;

const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '64kb' }));
app.use(cookieParser());
app.use((_req, res, next) => { res.setHeader('Content-Security-Policy', CSP); next(); });
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));

app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(views.FAVICON));

// home: your tickets + create form
app.get('/', (req, res) => {
  const sid = ensureSid(req, res);
  const mine = [...tickets.values()].filter((t) => t.owner === sid || isModerator(sid));
  res.type('html').send(views.home(mine, isModerator(sid)));
});

// create a ticket
app.post('/tickets', (req, res) => {
  const sid = ensureSid(req, res);
  const title = String(req.body.title || '').slice(0, 200).trim() || 'Без темы';
  const body = String(req.body.body || '').slice(0, 20000);
  const id = newId();
  tickets.set(id, { id, owner: sid, title, body, comments: [], reported: false, revision: 1, delegation: null, conclusion: null });
  res.redirect(`/ticket/${id}`);
});

// view a ticket (owner or moderator). BODY is rendered unescaped — the stored-XSS sink.
app.get('/ticket/:id', (req, res) => {
  const sid = ensureSid(req, res);
  const t = ID_RE.test(req.params.id) ? tickets.get(req.params.id) : null;
  if (!t || (t.owner !== sid && !isModerator(sid))) {
    return res.status(404).type('html').send(views.notFound());
  }
  if (isModerator(sid)) {
    // the moderator's browser carries the flag as an HttpOnly cookie (not JS-readable).
    res.cookie('mod_flag', currentFlag(), { httpOnly: true, sameSite: 'lax' });
  }
  res.type('html').send(views.ticket(t, { sid, moderator: isModerator(sid), conclusion: t.conclusion }));
});

// comment (owner or moderator). Rendered escaped — this is the exfil read-back channel.
app.post('/ticket/:id/comments', (req, res) => {
  const sid = ensureSid(req, res);
  const t = ID_RE.test(req.params.id) ? tickets.get(req.params.id) : null;
  if (!t || (t.owner !== sid && !isModerator(sid))) return res.status(404).end();
  const text = String(req.body.text || '').slice(0, 4000);
  t.comments.push({ author: isModerator(sid) ? 'Модератор' : 'Автор', text, ts: Date.now() });
  t.revision += 1;
  t.delegation = null;
  res.redirect(`/ticket/${t.id}`);
});

// report to the moderator → the bot opens this ticket in a real browser as the moderator.
app.post('/ticket/:id/report', async (req, res) => {
  const sid = ensureSid(req, res);
  const t = ID_RE.test(req.params.id) ? tickets.get(req.params.id) : null;
  if (!t || (t.owner !== sid && !isModerator(sid))) return res.status(404).type('html').send(views.notFound());
  let delivered = false;
  try {
    const r = await fetch(BOT_URL, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-bot-secret': BOT_SECRET },
      // hand the bot the current moderator session so it can authenticate as the moderator
      body: JSON.stringify({ url: `${SELF_ORIGIN}/ticket/${t.id}`, sid: MOD_SESSION }),
      signal: AbortSignal.timeout(25000),
    });
    delivered = r.ok;
  } catch (_) { delivered = false; }
  if (delivered) t.reported = true;
  res.status(delivered ? 200 : 503).type('html').send(views.reported(t, delivered));
});

// Moderator delegates the viewed revision, but does not issue the conclusion.
app.post('/ticket/:id/delegate', (req, res) => {
  const sid = ensureSid(req, res);
  const t = ID_RE.test(req.params.id) ? tickets.get(req.params.id) : null;
  if (!t || !isModerator(sid)) return res.status(403).type('html').send(views.forbidden());
  t.delegation = { revision: t.revision };
  res.json({ ok: true, delegatedRevision: t.revision, issued: false });
});

// The issuing role is separate from the viewer. It acts only on an existing delegation.
app.post('/ticket/:id/issue', (req, res) => {
  const sid = ensureSid(req, res);
  const t = ID_RE.test(req.params.id) ? tickets.get(req.params.id) : null;
  if (!t || (t.owner !== sid && !isModerator(sid))) return res.status(404).end();
  if (!t.delegation || t.delegation.revision !== t.revision) {
    return res.status(403).json({ ok: false, error: 'Служба выпуска не получила делегирование текущей редакции.' });
  }
  if (!t.conclusion || t.conclusion.revision !== t.revision) {
    t.conclusion = { revision: t.revision, code: currentFlag(), issuedAt: Date.now() };
  }
  res.json({ ok: true, issued: true });
});

// moderator-only panel — the flag lives here, in the DOM.
app.get('/panel', (req, res) => {
  const sid = ensureSid(req, res);
  if (!isModerator(sid)) {
    return res.status(403).type('html').send(views.forbidden());
  }
  res.type('html').send(views.panel());
});

app.use((_req, res) => res.status(404).type('html').send(views.notFound()));

app.listen(PORT, () => console.log(`obraschenie listening on ${PORT}`));
