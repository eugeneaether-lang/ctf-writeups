'use strict';
const fs = require('fs');
const crypto = require('crypto');
const ME_ID = '40817810570000112207';
const TREASURY_ID = '30101810145250000974';
function currentFlag() {
  try {
    const match = /^FLAG=(.*)$/m.exec(fs.readFileSync('/run/cyberflag.env', 'utf8'));
    if (match && match[1].trim()) return match[1].trim();
  } catch (_) { /* no rotated flag */ }
  return (process.env.FLAG || 'FLAG_NOT_CONFIGURED').trim();
}
const accounts = new Map();
accounts.set(ME_ID, { id: ME_ID, holder: 'ООО «Светлторг»', kind: 'partner', balance: 1842355, currency: 'BYN', transactions: [
  { id: 't-9001', date: '2026-01-12', amount: -45000, counterparty: 'Аренда, ИП Левчук', counterpartyId: null, note: 'Оплата аренды' },
  { id: 't-9003', date: '2026-01-15', amount: 9930, counterparty: 'Казначейство «Копилки»', counterpartyId: TREASURY_ID, note: 'Возврат комиссии' },
] });
accounts.set(TREASURY_ID, { id: TREASURY_ID, holder: 'Казначейство «Копилки»', kind: 'treasury', balance: 904255110, currency: 'BYN', transactions: [] });
const rates = [{ pair: 'USD/BYN', value: '3.26' }, { pair: 'EUR/BYN', value: '3.54' }];
const statements = new Map();
function addStatement(id, owner, revision, summary, internalReview, fullDocument) {
  statements.set(`${id}:${revision}`, { id, owner, revision, summary, internalReview, fullDocument, status: revision === 1 ? 'действующая' : 'архивная' });
}
addStatement('statement-svetlo', ME_ID, 1, 'Выписка Светлторга за январь', 'Проверка редакции 1 завершена', 'Полная выписка ООО «Светлторг», редакция 1.');
addStatement('statement-svetlo', ME_ID, 2, 'Выписка Светлторга за февраль', 'Проверка редакции 2 завершена', 'Полная выписка ООО «Светлторг», редакция 2.');
addStatement('statement-independent', ME_ID, 1, 'Независимая выписка по комиссии', 'Отдельная редакция 1', 'Независимая выписка компании.');
addStatement('statement-treasury', TREASURY_ID, 1, 'Служебная выписка казначейства', 'Внутренняя редакция R1: доступ к сведениям о редакции ограничен банком', currentFlag());
const confirmations = new Map();
function confirm(documentId, revision) {
  const id = crypto.randomBytes(12).toString('hex');
  confirmations.set(id, { id, owner: ME_ID, documentId, revision, action: 'READ_FULL', status: 'active' });
  return confirmations.get(id);
}
module.exports = { accounts, rates, statements, confirmations, confirm, ME_ID, TREASURY_ID, currentFlag };
