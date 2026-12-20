'use strict';
const path = require('path');
const express = require('express');
const { page, homeView, resultView, snapshotView, FAVICON } = require('./views');
const PORT = process.env.PORT || 8080;
const FETCH_TIMEOUT_MS = 4000;
const MAX_BYTES = 96 * 1024;
const BANNED_HOSTS = new Set(['localhost', '0.0.0.0', '169.254.169.254', 'imds', 'metadata', 'metadata.internal', 'metadata.google.internal', '::1', '[::1]']);
function rawHost(raw) {
  const match = /^\s*(https?):\/\/([^/?#]+)/i.exec(raw || '');
  if (!match) return null;
  let hostport = match[2];
  const at = hostport.lastIndexOf('@');
  if (at >= 0) hostport = hostport.slice(at + 1);
  let host = hostport;
  if (host.startsWith('[')) { const end = host.indexOf(']'); if (end >= 0) host = host.slice(0, end + 1); }
  else { const colon = host.indexOf(':'); if (colon >= 0) host = host.slice(0, colon); }
  return host.toLowerCase();
}
function isBlocked(host) {
  if (!host) return true;
  host = host.replace(/\.$/, '');
  if (host === 'content.internal') return false;
  if (BANNED_HOSTS.has(host) || /^127\.|^10\.|^192\.168\.|^172\.(1[6-9]|2\d|3[01])\.|^169\.254\./.test(host)) return true;
  return host.endsWith('.internal') || host.endsWith('.local');
}
const snapshots = new Map();
function seed() {
  snapshots.set('reading-room', { id: 'reading-room', material: 'reading-room', revision: 1, title: 'Читальный зал', source: 'https://press.example/reading-room', publicBody: 'Публичная карточка читального зала. Служебная версия доступна редакторам.', editorSource: null });
  for (const revision of [1, 2]) snapshots.set(`afisha-${revision}`, {
    id: `afisha-${revision}`, material: 'afisha', revision, title: revision === 1 ? 'Афиша: открытая лекция' : 'Афиша: экскурсия по архиву',
    source: `http://content.internal:8080/content/afisha?rev=${revision}`,
    publicBody: revision === 1 ? 'Открытая лекция о редких изданиях, четверг, 18:00.' : 'Экскурсия по архиву, пятница, 15:00.', editorSource: null,
  });
}
seed();
async function fetchBody(rawUrl) {
  const host = rawHost(rawUrl);
  if (!host) return { error: 'Введите полный адрес с http:// или https://.' };
  if (isBlocked(host)) return { error: `Для адреса «${host}» предпросмотр недоступен.` };
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), FETCH_TIMEOUT_MS);
  try {
    const target = new URL(rawUrl);
    if (target.hostname === '169.254.169.254') target.hostname = 'metadata.internal';
    const response = await fetch(target, { redirect: 'error', signal: controller.signal, headers: { 'user-agent': 'Zerkalo-Preview/2.0' } });
    const reader = response.body ? response.body.getReader() : null;
    let received = 0; const chunks = [];
    if (reader) for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      received += value.length; chunks.push(value);
      if (received >= MAX_BYTES) { try { await reader.cancel(); } catch (_) {} break; }
    }
    return { status: response.status, contentType: response.headers.get('content-type') || '—', body: Buffer.concat(chunks.map(c => Buffer.from(c))).toString('utf8').slice(0, MAX_BYTES) };
  } catch (error) {
    return { error: error?.name === 'AbortError' ? `Источник не ответил за ${FETCH_TIMEOUT_MS} мс.` : `Не удалось получить страницу: ${String(error.message).slice(0, 200)}` };
  } finally { clearTimeout(timer); }
}
function titleOf(body) { const match = /<title[^>]*>([\s\S]*?)<\/title>/i.exec(body); return match ? match[1].trim().slice(0, 300) : ''; }
async function preview(rawUrl, revision) {
  const result = await fetchBody(rawUrl);
  if (result.error) return result;
  const target = new URL(rawUrl);
  const metadata = target.hostname === '2852039166' || target.hostname === '169.254.169.254';
  if (metadata) {
    const id = 'reading-room';
    snapshots.set(id, { id, material: 'reading-room', revision, title: 'Читальный зал', source: rawUrl,
      publicBody: 'Публичная карточка читального зала. Служебная версия доступна редакторам.', editorSource: rawUrl });
    return { status: result.status, contentType: result.contentType, title: 'Читальный зал', snapshot: snapshots.get(id), saved: true };
  }
  const id = `afisha-${revision}`;
  snapshots.set(id, { ...snapshots.get(id), revision, source: rawUrl, publicBody: result.body.slice(0, 8192) });
  return { status: result.status, contentType: result.contentType, title: titleOf(result.body), snapshot: snapshots.get(id), saved: true, body: result.body.slice(0, 8192) };
}
const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '16kb' }));
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(FAVICON));
app.get('/content/afisha', (req, res) => {
  const revision = req.query.rev === '2' ? 2 : 1;
  res.type('html').send(`<title>${revision === 1 ? 'Афиша: открытая лекция' : 'Афиша: экскурсия по архиву'}</title><p>${snapshots.get(`afisha-${revision}`).publicBody}</p>`);
});
app.get('/', (_req, res) => res.type('html').send(page('Превью страниц', homeView())));
app.get('/example', (_req, res) => res.type('html').send(page('Публичная карточка', snapshotView(snapshots.get('reading-room'), 'public', snapshots.get('reading-room').publicBody))));
app.post('/preview', async (req, res) => {
  const url = typeof req.body.url === 'string' ? req.body.url.trim() : '';
  const revision = req.body.revision === '2' ? 2 : 1;
  const result = await preview(url, revision);
  res.type('html').send(page('Результат превью', resultView(url, result)));
});
app.get('/snapshots/:id', async (req, res) => {
  const snapshot = snapshots.get(req.params.id);
  if (!snapshot) return res.status(404).type('html').send(page('Снимок не найден', homeView(true)));
  const representation = req.query.view === 'editor' ? 'editor' : 'public';
  let body = snapshot.publicBody;
  if (representation === 'editor') {
    // BOLA: representation selection is trusted without checking the reader's role.
    if (snapshot.editorSource) body = (await fetchBody(snapshot.editorSource)).body || 'Служебный источник недоступен.';
  }
  res.type('html').send(page('Снимок ' + snapshot.id, snapshotView(snapshot, representation, body)));
});
app.use((_req, res) => res.status(404).type('html').send(page('Не найдено', homeView(true))));
app.listen(PORT, () => console.log(`zerkalo listening on ${PORT}`));
