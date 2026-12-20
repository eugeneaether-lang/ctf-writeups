'use strict';
const fs = require('fs');
const crypto = require('crypto');
const mongoose = require('mongoose');

const MONGO_URL = process.env.MONGO_URL || 'mongodb://127.0.0.1:27017/uyut';
const FLAG_FILE = '/run/cyberflag.env';
try { fs.rmSync(FLAG_FILE, { force: true }); } catch (_) { /* best effort */ }

function currentFlag() {
  try {
    const match = /^FLAG=(.*)$/m.exec(fs.readFileSync(FLAG_FILE, 'utf8'));
    if (match && match[1].trim()) return match[1].trim();
  } catch (_) { /* no pushed flag yet */ }
  return (process.env.FLAG || 'FLAG_NOT_CONFIGURED').trim();
}

const userSchema = new mongoose.Schema({
  username: { type: String, required: true, unique: true },
  password: { type: String, required: true },
  name: String,
  role: { type: String, default: 'resident' },
  home: String,
}, { versionKey: false });
const User = mongoose.model('User', userSchema);

const deviceSchema = new mongoose.Schema({
  deviceKey: { type: String, required: true, unique: true },
  name: String,
  kind: String,
  room: String,
  state: String,
  visibility: { type: String, default: 'resident' },
  model: String,
  serial: String,
  installed: String,
  note: String,
}, { versionKey: false });
const Device = mongoose.model('Device', deviceSchema);

const residentDevices = [
  { deviceKey: 'light-hall', name: 'Свет — гостиная', kind: 'light', room: 'Гостиная', state: 'выкл', model: 'Lumiere L2', serial: 'DM-L2-1042', installed: '14.02.2024', note: 'Основное освещение, два сценарных выключателя.' },
  { deviceKey: 'lamp-hall', name: 'Торшер', kind: 'light', room: 'Гостиная', state: 'яркость 40%', model: 'Lumiere Floor', serial: 'DM-LF-1043', installed: '14.02.2024', note: 'Тёплый свет для чтения.' },
  { deviceKey: 'socket-tv', name: 'Розетка — телевизор', kind: 'socket', room: 'Гостиная', state: 'вкл · 64 Вт', model: 'Volt S1', serial: 'DM-S1-1044', installed: '03.03.2024', note: 'Учёт энергии включён.' },
  { deviceKey: 'heat-bath', name: 'Тёплый пол — ванная', kind: 'heat', room: 'Ванная', state: '27 °C', model: 'Terma T27', serial: 'DM-T27-1045', installed: '20.10.2024', note: 'Терморегулятор под плиткой.' },
  { deviceKey: 'leak-bath', name: 'Датчик протечки — ванная', kind: 'sensor', room: 'Ванная', state: 'норма', model: 'Aqua Guard A1', serial: 'DM-A1-1046', installed: '20.10.2024', note: 'Контроль под ванной, самопроверка раз в сутки.' },
  { deviceKey: 'light-kitchen', name: 'Свет — кухня', kind: 'light', room: 'Кухня', state: 'яркость 80%', model: 'Lumiere L2', serial: 'DM-L2-1047', installed: '11.01.2025', note: 'Рабочая зона и общее освещение.' },
  { deviceKey: 'socket-kettle', name: 'Розетка — чайник', kind: 'socket', room: 'Кухня', state: 'выкл', model: 'Volt S1', serial: 'DM-S1-1048', installed: '11.01.2025', note: 'Локальная кнопка отключения.' },
  { deviceKey: 'leak-kitchen', name: 'Датчик протечки — кухня', kind: 'sensor', room: 'Кухня', state: 'норма', model: 'Aqua Guard A1', serial: 'DM-A1-1049', installed: '12.03.2025', note: 'Контроль под мойкой, самопроверка раз в сутки.' },
];
const serviceDevice = {
  deviceKey: 'domovoy-core', name: 'Шлюз Домовой-Core', kind: 'gateway', room: 'Серверная', state: 'online',
  visibility: 'service', model: 'Домовой-Core R3', serial: 'CORE-BY-001', installed: '01.09.2023',
  note: 'Центральный шлюз дома. Сервисная карточка доступна обслуживающей организации.',
};

async function connectAndSeed({ retries = 30, delayMs = 1000 } = {}) {
  for (let i = 0; ; i += 1) {
    try {
      await mongoose.connect(MONGO_URL, { serverSelectionTimeoutMS: 2000 });
      break;
    } catch (error) {
      if (i >= retries) throw error;
      await new Promise(resolve => setTimeout(resolve, delayMs));
    }
  }

  await User.updateOne({ username: 'admin' }, { $set: {
    password: crypto.randomBytes(32).toString('hex'), name: 'Администратор «Домового»', role: 'admin', home: 'Служебный контур',
  } }, { upsert: true });
  for (const resident of [
    { username: 'o.petrova', password: 'sunflower-77', name: 'Ольга Петрова', home: 'кв. 42, ул. Сурганова' },
    { username: 'd.marozau', password: 'Zima2025!', name: 'Дзмітры Мароз', home: 'кв. 9, пр. Дзержинского' },
    { username: 'guest', password: 'guest', name: 'Гостевой профиль', home: 'демо-квартира' },
  ]) {
    await User.updateOne({ username: resident.username }, { $set: { ...resident, role: 'resident' } }, { upsert: true });
  }

  // Stable keys and replacement keep restarts idempotent, including old persistent volumes.
  await Device.deleteMany({ deviceKey: { $nin: [...residentDevices, serviceDevice].map(device => device.deviceKey) } });
  for (const device of [...residentDevices, serviceDevice]) {
    await Device.replaceOne({ deviceKey: device.deviceKey }, { visibility: 'resident', ...device }, { upsert: true });
  }
}

module.exports = { mongoose, User, Device, connectAndSeed, MONGO_URL, currentFlag };
