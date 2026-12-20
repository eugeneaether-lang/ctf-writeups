'use strict';
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const data = require('./data');
const { deepMerge, ReservedKeyError } = require('./merge');
const { page, authView, appView, exportView, forbiddenView, stateView, FAVICON } = require('./views');
const PORT = process.env.PORT || 8080;
const sessions = new Map();
function startSession(res, login) {
  const sid = crypto.randomBytes(18).toString('hex');
  sessions.set(sid, login);
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax', maxAge: 3 * 3600 * 1000 });
}
function currentUser(req) {
  const login = sessions.get(req.cookies?.sid);
  return login ? data.users.get(login) : null;
}
function requireUser(req, res) {
  const user = currentUser(req);
  if (!user) res.redirect('/?mode=login');
  return user;
}
const app = express();
app.disable('x-powered-by');
app.use(express.urlencoded({ extended: false, limit: '32kb' }));
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(FAVICON));
app.get('/', (req, res) => currentUser(req) ? res.redirect('/app') : res.send(authView({ mode: req.query.mode === 'register' ? 'register' : 'login' })));
app.post('/register', (req, res) => {
  const login = String(req.body?.login || '').trim().toLowerCase();
  const password = String(req.body?.password || '');
  const display = String(req.body?.display || '').trim();
  if (!/^[a-z0-9._-]{3,32}$/.test(login) || password.length < 4) return res.status(400).send(authView({ mode: 'register', error: 'Логин: 3–32 символа [a-z0-9._-]. Пароль: от 4 символов.' }));
  if (data.users.has(login)) return res.status(409).send(authView({ mode: 'register', error: 'Такой логин уже занят.' }));
  data.addUser(login, display || login, password);
  startSession(res, login);
  res.redirect('/app');
});
app.post('/login', (req, res) => {
  const login = String(req.body?.login || '').trim().toLowerCase();
  const user = data.users.get(login);
  if (!user || user.password !== String(req.body?.password || '')) return res.status(401).send(authView({ mode: 'login', error: 'Неверный логин или пароль.' }));
  startSession(res, login);
  res.redirect('/app');
});
app.get('/logout', (req, res) => { sessions.delete(req.cookies?.sid); res.clearCookie('sid'); res.redirect('/'); });
app.get('/api/me', (req, res) => {
  const user = currentUser(req);
  if (!user) return res.status(401).json({ error: 'unauthorized' });
  res.json({ login: user.login, role: 'author', isStaff: false });
});
app.get('/app', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  res.send(appView({ user, forms: data.formsOf(), error: req.query.error || '', saved: req.query.saved === '1' }));
});
app.post('/app/settings', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  let patch;
  try { patch = JSON.parse(String(req.body?.patch || '')); }
  catch (_) { return res.status(400).send(appView({ user, forms: data.formsOf(), error: 'Не удалось разобрать JSON.' })); }
  if (!patch || Array.isArray(patch) || typeof patch !== 'object') return res.status(400).send(appView({ user, forms: data.formsOf(), error: 'Ожидается JSON-объект настроек.' }));
  try { deepMerge(user.settings, patch); }
  catch (error) {
    if (error instanceof ReservedKeyError) return res.status(400).send(appView({ user, forms: data.formsOf(), error: `Ключ «${error.key}» запрещён.` }));
    throw error;
  }
  res.redirect('/app?saved=1');
});
app.post('/app/reset', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  data.resetSettings(user);
  res.redirect('/app');
});
function ordinaryExport(user, formId) {
  const form = data.formsOf().find(item => item.id === formId);
  if (!form) return null;
  const delimiter = form.ownDelimiter || user.settings.delimiter;
  return { form, content: `response_id${delimiter}score${delimiter}comment\n1001${delimiter}5${delimiter}Практические примеры\n`, effective: { encoding: user.settings.encoding, delimiter } };
}
app.get('/app/export', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  const result = ordinaryExport(user, req.query.form);
  if (!result) return res.status(404).send(stateView({ code: '404', title: 'Выгрузка не найдена', text: 'Проверьте ссылку на форму.' }));
  res.send(exportView({ user, result }));
});
app.get('/app/export/service', (req, res) => {
  const user = requireUser(req, res);
  if (!user) return;
  // Permission belongs to this export's dedicated workspace policy, not account role.
  if (user.policy.moderationExport !== true) return res.status(403).send(forbiddenView({ user }));
  res.set('Cache-Control', 'no-store');
  res.send(exportView({ user, service: true, result: { form: { title: 'Служебная выгрузка модерации' }, effective: { encoding: user.settings.encoding, delimiter: user.settings.delimiter }, content: `dataset${user.settings.delimiter}moderation_key\nworkspace${user.settings.delimiter}${data.currentFlag()}\n` } }));
});
app.use((req, res) => res.status(404).send(stateView({ code: '404', title: 'Страница не найдена', text: 'Такого раздела в «Отклике» нет.' })));
app.listen(PORT, () => console.log(`Отклик listening on :${PORT}`));
