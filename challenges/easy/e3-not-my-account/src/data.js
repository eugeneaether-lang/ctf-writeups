'use strict';
/*
 * Seed data for «Сальдо» — E3 "Not My Account" (IDOR / BOLA).
 *
 * Identifiers are RANDOM per boot (crypto.randomBytes). There is no sequential space to
 * enumerate — the only way to learn another account's invoice id is the legitimate
 * cross-reference the app leaks (the «основание» field on a correction invoice).
 *
 * The flag lives in the private `memo` of an invoice owned by the Finance department
 * (`fin_dept`), an account with a random password that never logs in. The object-level
 * endpoint returns that invoice to ANY authenticated user (the BOLA) — that is the bug.
 */
const crypto = require('crypto');
const fs = require('fs');

// The flag is read on every access: from /run/cyberflag.env once the platform has pushed a new
// one into this running container (docker cp), otherwise from $FLAG.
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

const newId = () => crypto.randomBytes(6).toString('hex'); // 12 hex chars, e.g. "3f9a1c4e2b07"

// --- users --------------------------------------------------------------------
// login -> { login, display, password, role }
const users = new Map();
function addUser(login, display, password, role = 'client') {
  users.set(login, { login, display, password, role });
  return users.get(login);
}

// The Finance department account. Unreachable by login: random password, surfaced nowhere.
// Owns the flag-bearing invoice.
const FIN = addUser('fin_dept', 'Финансовый отдел', crypto.randomBytes(24).toString('hex'), 'staff');

// --- invoices -----------------------------------------------------------------
// id -> invoice. `owner` is a user login. `memo` is the private internal note (not shown in lists).
const invoices = new Map();
function addInvoice(inv) {
  const id = inv.id || newId();
  invoices.set(id, { id, ...inv });
  return invoices.get(id);
}

// The target: a closed-quarter reconciliation invoice held by the finance department.
// Its memo carries the reconciliation key — i.e. the flag.
const FLAG_INVOICE = addInvoice({
  number: 'СЧ-2026-0007',
  owner: FIN.login,
  ownerName: FIN.display,
  counterparty: 'ООО «Ковчег-Сервис»',
  inn: '191623408', // УНП
  amount: 184_500_00, // в копейках
  status: 'paid',
  issued: '2026-06-30',
  due: '2026-07-14',
  subject: 'Закрытие II квартала — сверка взаиморасчётов',
});
// A getter, not a string: the memo must follow a flag the platform rotates at runtime.
Object.defineProperty(FLAG_INVOICE, 'memo', {
  enumerable: true,
  get: () => `Ключ сверки для закрытия квартала: ${currentFlag()}. ` +
    'Служебная пометка финотдела — не передавать контрагентам и не прикладывать к актам.',
});

// Realistic line items for the invoice detail view (cosmetic).
const PLAYER_LINES = [
  { name: 'Тариф «Бизнес», 1 месяц', qty: 1, price: 89_00 },
  { name: 'Дополнительное рабочее место', qty: 3, price: 15_00 },
];

/**
 * Seed a freshly-registered client with their starter invoices and return them.
 * One of them is a correction whose «основание» references FLAG_INVOICE.id — the breadcrumb.
 */
function seedFor(user) {
  const mine = [
    addInvoice({
      number: 'СЧ-2026-1042',
      owner: user.login,
      ownerName: user.display,
      counterparty: 'ООО «Сальдо»',
      inn: '193456781',
      amount: 134_00,
      status: 'paid',
      issued: '2026-08-03',
      due: '2026-08-17',
      subject: 'Подписка на сервис, август',
      related: null,
      lines: PLAYER_LINES,
      memo: 'Оплачено картой *4431. Акт выполненных работ отправлен на e-mail.',
    }),
    addInvoice({
      number: 'СЧ-2026-1108',
      owner: user.login,
      ownerName: user.display,
      counterparty: 'ООО «Сальдо»',
      inn: '193456781',
      amount: 134_00,
      status: 'pending',
      issued: '2026-09-03',
      due: '2026-10-03',
      subject: 'Подписка на сервис, сентябрь',
      lines: PLAYER_LINES,
      memo: 'Ожидает оплаты. Повторное уведомление выслано.',
    }),
    // The breadcrumb: a correction invoice that cites the finance department's invoice.
    addInvoice({
      number: 'СЧ-2026-1121',
      owner: user.login,
      ownerName: user.display,
      counterparty: 'Финансовый отдел',
      inn: '193456781',
      amount: 0,
      status: 'draft',
      issued: '2026-09-05',
      due: '',
      subject: 'Корректировка по итогам сверки',
      related: FLAG_INVOICE.id, // <-- points at an invoice this client does NOT own
      memo: 'Черновик. Основание — счёт Финансового отдела по сверке за II квартал.',
    }),
  ];
  // The first pair demonstrates a safe same-owner relationship; the correction references Finance.
  mine[0].related = mine[1].id;
  return mine;
}

function invoicesOf(login) {
  return [...invoices.values()].filter((i) => i.owner === login);
}

module.exports = {
  currentFlag, users, addUser, invoices, addInvoice, seedFor, invoicesOf, newId, FIN, FLAG_INVOICE,
};
