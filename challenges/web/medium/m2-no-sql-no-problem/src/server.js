'use strict';
const crypto = require('crypto');
const path = require('path');
const express = require('express');
const cookieParser = require('cookie-parser');
const { User, Device, connectAndSeed, currentFlag } = require('./db');
const { loginView, appView, stateView, FAVICON } = require('./views');

const PORT = process.env.PORT || 8080;
const sessions = new Map();
const sessionDuration = 3 * 3600 * 1000;

function startSession(res, username) {
  const sid = crypto.randomBytes(18).toString('hex');
  sessions.set(sid, { username });
  setTimeout(() => sessions.delete(sid), sessionDuration).unref();
  res.cookie('sid', sid, { httpOnly: true, sameSite: 'lax', maxAge: sessionDuration });
}
async function currentUser(req) {
  const sid = req.cookies && req.cookies.sid;
  const username = sid && sessions.get(sid)?.username;
  return username ? User.findOne({ username }).lean() : null;
}
function publicUser(user) {
  return { username: user.username, name: user.name, role: user.role, home: user.home };
}

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '16kb', strict: true }));
app.use(express.urlencoded({ extended: false }));
app.use(cookieParser());
app.use('/public', express.static(path.join(__dirname, 'public'), { maxAge: '1h' }));
app.get('/healthz', (_req, res) => res.type('text/plain').send('ok'));
app.get('/favicon.svg', (_req, res) => res.type('image/svg+xml').send(FAVICON));

app.get('/', async (req, res) => {
  if (await currentUser(req)) return res.redirect('/app');
  res.send(loginView({}));
});
app.post('/api/login', async (req, res) => {
  const body = req.body || {};
  if (typeof body.username !== 'string' || typeof body.password !== 'string') {
    return res.status(400).json({ ok: false, error: 'Логин и пароль должны быть строками.' });
  }
  const user = await User.findOne({ username: body.username, password: body.password }).lean();
  if (!user) return res.status(401).json({ ok: false, error: 'Неверный логин или пароль.' });
  startSession(res, user.username);
  res.json({ ok: true, user: publicUser(user) });
});
app.get('/logout', (req, res) => {
  const sid = req.cookies && req.cookies.sid;
  if (sid) sessions.delete(sid);
  res.clearCookie('sid');
  res.redirect('/');
});
app.get('/api/me', async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.status(401).json({ ok: false, error: 'unauthorized' });
  res.json({ ok: true, user: publicUser(user) });
});

function invalidFilter(value) {
  if (value === undefined) return false;
  if (typeof value === 'string') return value.length > 80;
  if (!value || Array.isArray(value) || typeof value !== 'object') return true;
  const entries = Object.entries(value);
  return entries.length !== 1 || !['$eq', '$ne'].includes(entries[0][0])
    || typeof entries[0][1] !== 'string' || entries[0][1].length > 80;
}

// Browser forms submit scalar values. The JSON API uses the same document selector,
// but does not coerce nested values back into strings: that distinction is the task.
async function selectDevices(filters) {
  const selector = { visibility: 'resident' };
  for (const field of ['room', 'kind', 'state', 'visibility']) {
    if (filters[field] !== undefined && filters[field] !== '') selector[field] = filters[field];
  }
  const documents = await Device.find(selector).sort({ room: 1, name: 1 }).lean();
  return documents.map(device => ({
    id: device.deviceKey, name: device.name, kind: device.kind, room: device.room,
    state: device.state, visibility: device.visibility, model: device.model,
    serial: device.serial, installed: device.installed, note: device.note,
    ...(device.visibility === 'service' ? { service: { organization: 'ООО «Домовой-сервис»', maintenanceCode: currentFlag() } } : {}),
  }));
}

app.get('/app', async (req, res) => {
  const user = await currentUser(req);
  if (!user) return res.redirect('/');
  if (['room', 'kind', 'state'].some(field => invalidFilter(req.query[field]))) {
    return res.status(400).send(appView({ user: publicUser(user), devices: [], filters: req.query, error: 'Проверьте формат фильтра.' }));
  }
  const devices = await selectDevices(req.query);
  res.send(appView({ user: publicUser(user), devices, filters: req.query }));
});
app.post('/api/devices/query', async (req, res) => {
  if (!await currentUser(req)) return res.status(401).json({ ok: false, error: 'Требуется вход.' });
  const filters = req.body || {};
  if (Object.keys(filters).some(field => !['room', 'kind', 'state', 'visibility'].includes(field))
      || Object.values(filters).some(invalidFilter)) {
    return res.status(400).json({ ok: false, error: 'Неверный формат фильтра.', devices: [] });
  }
  const devices = await selectDevices(filters);
  res.json({ ok: true, count: devices.length, devices });
});
app.get('/api/devices/:id', async (req, res) => {
  if (!await currentUser(req)) return res.status(401).json({ ok: false, error: 'Требуется вход.' });
  const device = await Device.findOne({ deviceKey: req.params.id, visibility: 'resident' }).lean();
  if (!device) return res.status(403).json({ ok: false, error: 'Устройство недоступно в гостевом профиле.' });
  res.json({ ok: true, device: (await selectDevices({ visibility: device.deviceKey === 'domovoy-core' ? 'service' : 'resident', kind: device.kind })).find(item => item.id === device.deviceKey) });
});

app.use((req, res) => res.status(404).send(stateView({
  code: '404', title: 'Не найдено', text: 'Такого раздела в панели «Домовой» нет.', ctaHref: '/app', ctaText: 'В панель',
})));

connectAndSeed()
  .then(() => app.listen(PORT, () => console.log(`Домовой listening on :${PORT}`)))
  .catch(error => { console.error('startup failed:', error.message); process.exit(1); });
