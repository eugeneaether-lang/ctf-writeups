'use strict';
const fs = require('fs');
const FLAG_FILE = '/run/cyberflag.env';
try { fs.rmSync(FLAG_FILE, { force: true }); } catch (_) { /* best effort */ }
function currentFlag() {
  try {
    const match = /^FLAG=(.*)$/m.exec(fs.readFileSync(FLAG_FILE, 'utf8'));
    if (match && match[1].trim()) return match[1].trim();
  } catch (_) { /* no pushed flag */ }
  return (process.env.FLAG || 'FLAG_NOT_CONFIGURED').trim();
}
const users = new Map();

function freshSettings() {
  // A dedicated prototype chain per workspace, never Object.prototype.
  const policy = Object.assign(Object.create(null), { moderationExport: false });
  function WorkspaceSettings() {
    this.encoding = 'UTF-8';
    this.delimiter = ',';
    this.signature = 'Отклик · рабочая область';
  }
  WorkspaceSettings.prototype = policy;
  policy.constructor = WorkspaceSettings;
  const settings = new WorkspaceSettings();
  return { settings, policy };
}
function addUser(login, display, password) {
  const user = { login, display, password, role: 'author', joined: '2026-12-16', ...freshSettings() };
  users.set(login, user);
  return user;
}
function resetSettings(user) { Object.assign(user, freshSettings()); }
function formsOf() {
  return [
    { id: 'webinar', title: 'Обратная связь после вебинара', responses: 184, ownDelimiter: ';' },
    { id: 'course', title: 'Оценка курса «Основы БД»', responses: 47 },
  ];
}
module.exports = { currentFlag, users, addUser, resetSettings, formsOf };
