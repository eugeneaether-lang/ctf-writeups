'use strict';
// Server-rendered views for «Сальдо». Plain template literals, auto-escaped, no client framework.

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Amounts are stored in kopecks. Format as "184 500,00 BYN" with NBSP grouping (deterministic).
function money(kop) {
  const neg = kop < 0;
  const abs = Math.abs(kop | 0);
  const whole = Math.floor(abs / 100).toString().replace(/\B(?=(\d{3})+(?!\d))/g, ' ');
  const cents = String(abs % 100).padStart(2, '0');
  return `${neg ? '−' : ''}${whole},${cents} BYN`;
}
const rub = money; // kept for older imports

// "2026-03-31" -> "31.03.2026"
function date(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
  return m ? `${m[3]}.${m[2]}.${m[1]}` : (iso || '—');
}

const STATUS = {
  paid: { label: 'Оплачен', cls: 'ok' },
  pending: { label: 'Ожидает оплаты', cls: 'warn' },
  draft: { label: 'Черновик', cls: 'muted' },
  overdue: { label: 'Просрочен', cls: 'bad' },
};
const badge = (s) => {
  const st = STATUS[s] || { label: s, cls: 'muted' };
  return `<span class="badge badge--${st.cls}">${esc(st.label)}</span>`;
};

// Inline SVG favicon: a quarterly-calendar sheet with the red day window.
const FAVICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
  '<rect width="32" height="32" rx="6" fill="#16573e"/>' +
  '<rect x="6" y="9" width="20" height="17" rx="1.5" fill="#fbfbf9"/>' +
  '<path d="M9 14h2M13 14h2M17 14h2M21 14h2M9 18h2M13 18h2M21 18h2M9 22h2M13 22h2M17 22h2" stroke="#26282b" stroke-width="1.6"/>' +
  '<rect x="15.6" y="16.4" width="4.8" height="3.4" fill="none" stroke="#d2322b" stroke-width="1.5"/></svg>';

const MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">' +
  '<rect width="32" height="32" rx="6" class="mark__bg"/>' +
  '<rect x="6" y="9" width="20" height="17" rx="1.5" class="mark__sheet"/>' +
  '<path d="M9 14h2M13 14h2M17 14h2M21 14h2M9 18h2M13 18h2M21 18h2M9 22h2M13 22h2M17 22h2" class="mark__days"/>' +
  '<rect x="15.6" y="16.4" width="4.8" height="3.4" class="mark__win"/></svg>';

const ASSET_V = '2.8.0';

const ICONS = {
  home: '<path d="M3 11l9-7 9 7v9a1 1 0 0 1-1 1h-5v-6H9v6H4a1 1 0 0 1-1-1z"/>',
  doc: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5M9 13h6M9 17h6"/>',
  stamp: '<path d="M5 21h14M6 17h12v-3a2 2 0 0 0-2-2h-2l1-6a3 3 0 0 0-6 0l1 6H8a2 2 0 0 0-2 2z"/>',
  card: '<rect x="3" y="5" width="18" height="14" rx="2"/><path d="M3 10h18M7 15h4"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7"/>',
  box: '<path d="M21 8l-9-5-9 5v8l9 5 9-5z"/><path d="M3 8l9 5 9-5M12 13v8"/>',
  chart: '<path d="M4 20V10M10 20V4M16 20v-8M22 20H2"/>',
  cog: '<circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.7 1.7 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.7 1.7 0 0 0-1.8-.3 1.7 1.7 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.7 1.7 0 0 0-1.1-1.5 1.7 1.7 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.7 1.7 0 0 0 .3-1.8 1.7 1.7 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.7 1.7 0 0 0 1.5-1.1 1.7 1.7 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.7 1.7 0 0 0 1.8.3H9a1.7 1.7 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.7 1.7 0 0 0 1 1.5 1.7 1.7 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.7 1.7 0 0 0-.3 1.8V9a1.7 1.7 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.7 1.7 0 0 0-1.5 1z"/>',
  help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9a2.5 2.5 0 0 1 4.9.8c0 1.7-2.4 2.2-2.4 3.7M12 17h.01"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  plus: '<path d="M12 5v14M5 12h14"/>',
  download: '<path d="M12 3v12M7 10l5 5 5-5M4 21h16"/>',
  send: '<path d="M22 2 11 13M22 2l-7 20-4-9-9-4z"/>',
  lock: '<rect x="5" y="11" width="14" height="10" rx="2"/><path d="M8 11V7a4 4 0 0 1 8 0v4"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
};
const ic = (name, size = 16) =>
  `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
  `stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

function page({ title, body, bodyClass = '' }) {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — Сальдо</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/public/fonts/golos-text-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/public/app.css?v=${ASSET_V}">
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${body}
</body>
</html>`;
}

// --- quarterly calendar strip ----------------------------------------------------------
const MONTHS = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август', 'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];
const WD = ['Пн', 'Вт', 'Ср', 'Чт', 'Пт', 'Сб', 'Вс'];
// Fixed public holidays in Belarus (month-day).
const HOLIDAYS = new Set(['01-01', '01-02', '01-07', '03-08', '05-01', '05-09', '07-03', '11-07', '12-25']);
const pad = (n) => String(n).padStart(2, '0');
const isoOf = (y, m, d) => `${y}-${pad(m + 1)}-${pad(d)}`;
function todayIso() {
  const t = new Date();
  return isoOf(t.getFullYear(), t.getMonth(), t.getDate());
}

/**
 * Three month grids starting at (year, month). `marks` maps an ISO day to [{ kind, label }],
 * kind ∈ issued | due | paid | tax. Today sits in the red window when it is in range.
 */
function quarterStrip({ year, month, marks = new Map(), caption = '' }) {
  const today = todayIso();
  const blocks = [];
  for (let k = 0; k < 3; k += 1) {
    const m = (month + k) % 12;
    const y = year + Math.floor((month + k) / 12);
    const first = (new Date(y, m, 1).getDay() + 6) % 7; // Monday-based
    const days = new Date(y, m + 1, 0).getDate();
    const cells = [];
    for (let i = 0; i < first; i += 1) cells.push('<span class="cal__d is-pad"></span>');
    for (let d = 1; d <= days; d += 1) {
      const iso = isoOf(y, m, d);
      const wd = (first + d - 1) % 7;
      const cls = ['cal__d'];
      if (wd >= 5 || HOLIDAYS.has(iso.slice(5))) cls.push('is-red');
      if (iso === today) cls.push('is-today');
      const ms = marks.get(iso) || [];
      ms.forEach((x) => cls.push(`has-${x.kind}`));
      const title = ms.map((x) => x.label).join('; ');
      cells.push(`<span class="${cls.join(' ')}"${title ? ` title="${esc(title)}"` : ''}>${d}</span>`);
    }
    blocks.push(`
      <div class="cal__m">
        <p class="cal__mn">${MONTHS[m]} <span>${y}</span></p>
        <div class="cal__g">${WD.map((w, i) => `<span class="cal__w${i >= 5 ? ' is-red' : ''}">${w}</span>`).join('')}${cells.join('')}</div>
      </div>`);
  }
  return `
    <div class="cal">
      <div class="cal__ms">${blocks.join('')}</div>
      <script>(function(){var s=document.currentScript.previousElementSibling,t=s.querySelector('.is-today');if(t&&s.scrollWidth>s.clientWidth){var m=t.closest('.cal__m');s.scrollLeft=m.offsetLeft-s.offsetLeft;}})();</script>
      <p class="cal__legend">
        <span class="lg lg--issued">выставлен</span>
        <span class="lg lg--due">срок оплаты</span>
        <span class="lg lg--paid">оплачен</span>
        <span class="lg lg--tax">отчётность</span>
        <span class="lg lg--today">сегодня</span>
        ${caption ? `<span class="cal__cap">${caption}</span>` : ''}
      </p>
    </div>`;
}

// УСН: declaration by the 20th and payment by the 22nd of the month after each quarter.
function addTaxMarks(marks, year, month) {
  for (let k = 0; k < 3; k += 1) {
    const m = (month + k) % 12;
    const y = year + Math.floor((month + k) / 12);
    if (m % 3 !== 0) continue; // only the first month of a quarter
    const q = m === 0 ? 4 : m / 3;
    const add = (d, label) => {
      const iso = isoOf(y, m, d);
      marks.set(iso, [...(marks.get(iso) || []), { kind: 'tax', label }]);
    };
    add(20, `Декларация по УСН за ${q === 4 ? 'IV' : ['I', 'II', 'III'][q - 1]} квартал`);
    add(22, 'Уплата налога при УСН');
  }
  return marks;
}

// --- auth --------------------------------------------------------------------------
function authView({ mode = 'login', error = '', login = '', display = '' } = {}) {
  const isReg = mode === 'register';
  const action = isReg ? '/register' : '/login';
  const t = new Date();
  const qStart = Math.floor(t.getMonth() / 3) * 3;
  const marks = addTaxMarks(new Map(), t.getFullYear(), qStart);

  const body = `
<header class="band">
  <div class="band__in">
    <a class="brand brand--band" href="/">${MARK}<span>Сальдо</span></a>
    <p class="band__line">Счета, акты и сверки для бухгалтерии</p>
    <span class="band__hint">${isReg ? 'Уже работаете в Сальдо? <a href="/?mode=login">Войти</a>'
    : 'Нет кабинета? <a href="/?mode=register">Зарегистрироваться</a>'}</span>
  </div>
</header>
<main class="auth">
  <form class="auth__form" method="post" action="${action}" autocomplete="off">
    <h1>${isReg ? 'Регистрация кабинета' : 'Вход в кабинет'}</h1>
    <p class="auth__lede">${isReg
    ? 'Бесплатно на 14 дней. В новом кабинете сразу будут примеры счетов.'
    : 'Счета, акты и сверки вашей организации.'}</p>
    ${error ? `<div class="alert" role="alert">${esc(error)}</div>` : ''}
    ${isReg ? `
    <label class="field">
      <span>Организация или ИП</span>
      <input name="display" value="${esc(display)}" placeholder="ООО «Ромашка»" maxlength="80">
    </label>` : ''}
    <label class="field">
      <span>Логин</span>
      <input name="login" value="${esc(login)}" required maxlength="32" autocapitalize="off" spellcheck="false">
      ${isReg ? '<small>3–32 символа: латиница, цифры, точка, дефис, подчёркивание.</small>' : ''}
    </label>
    <label class="field">
      <span class="field__row">Пароль ${isReg ? '' : '<span class="muted">Забыли? Напишите в поддержку</span>'}</span>
      <input name="password" type="password" required maxlength="128">
      ${isReg ? '<small>Не короче 4 символов.</small>' : ''}
    </label>
    <button class="btn" type="submit">${isReg ? 'Создать кабинет' : 'Войти'}</button>
    ${isReg ? '<p class="auth__legal">Нажимая «Создать кабинет», вы принимаете условия публичной оферты.</p>' : ''}
  </form>

  <section class="auth__quarter" aria-labelledby="q-h">
    <h2 id="q-h">Этот квартал</h2>
    ${quarterStrip({ year: t.getFullYear(), month: qStart, marks, caption: 'Сроки по УСН подставляются автоматически.' })}
  </section>
</main>
<footer class="auth-foot">© 2026 ООО «Сальдо» · УНП 193456781 · support@saldo.by · +375 17 388-20-20</footer>`;
  return page({ title: isReg ? 'Регистрация' : 'Вход', body, bodyClass: 'is-auth' });
}

// --- app shell ---------------------------------------------------------------------
const sections = [
  ['home', 'Главная'], ['doc', 'Счета'], ['stamp', 'Акты'], ['card', 'Платежи'],
  ['users', 'Контрагенты'], ['box', 'Товары и услуги'], ['chart', 'Отчёты'],
  ['cog', 'Настройки'], ['help', 'Помощь'],
];

function shell(user, inner, active = 'doc') {
  const name = user.display || user.login;
  const initial = esc(name.slice(0, 1).toUpperCase());
  const nav = sections.map(([key, label]) => {
    const href = key === 'doc' ? '/app' : '/app?section=' + key;
    return `<a href="${href}"${active === key ? ' class="on" aria-current="page"' : ''}>${ic(key)}<span>${label}</span></a>`;
  });

  return `
<div class="shell">
  <aside class="sb">
    <a class="brand" href="/app">${MARK}<span>Сальдо</span></a>
    <div class="org">
      <span class="org__av">${initial}</span>
      <span class="org__name">${esc(name)}<small>${esc(user.login)}</small></span>
    </div>
    <nav class="sb__nav" aria-label="Разделы">${nav.slice(0, -2).join('')}</nav>
    <nav class="sb__foot" aria-label="Кабинет">${nav.slice(-2).join('')}</nav>
  </aside>
  <div class="main">
    <header class="tb">
      <form class="tb__search" role="search" action="/app" method="get">${ic('search', 15)}<input id="q" name="q" type="search" placeholder="Номер счёта, контрагент или назначение" aria-label="Поиск по счетам"></form>
      <span class="spacer"></span>
      <span class="tb__phone">Поддержка: +375 17 388-20-20</span>
      <a class="tb__out" href="/logout" title="Выйти">${ic('logout')}<span>Выйти</span></a>
    </header>
    <div class="content">${inner}</div>
  </div>
</div>
<script>
(function () {
  var compact = document.getElementById('compact');
  var current = document.querySelector('.sb__nav [aria-current]');
  if (current && matchMedia('(max-width: 760px)').matches) {
    current.scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }
  try { document.body.classList.toggle('compact', sessionStorage.getItem('saldo:compact') === '1'); } catch (_) {}
  if (compact) {
    compact.checked = document.body.classList.contains('compact');
    compact.addEventListener('change', function () {
      document.body.classList.toggle('compact', compact.checked);
      try { sessionStorage.setItem('saldo:compact', compact.checked ? '1' : '0'); } catch (_) {}
    });
  }
})();
</script>`;
}

function plural(n, one, few, many) {
  const m10 = n % 10; const m100 = n % 100;
  if (m10 === 1 && m100 !== 11) return one;
  if (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) return few;
  return many;
}

function sectionView(user, invoices, [key, title]) {
  const invoiceLink = i => `<a href="/app/invoice/${esc(i.id)}">${esc(i.number)}</a>`;
  const total = rows => money(rows.reduce((sum, i) => sum + i.amount, 0));
  const table = (head, rows) => `<div class="tblwrap"><table class="tbl">
    <thead><tr>${head.map(h => `<th scope="col">${h}</th>`).join('')}</tr></thead>
    <tbody>${rows.map(row => `<tr>${row.map((cell, i) => `<td data-label="${head[i]}">${cell}</td>`).join('')}</tr>`).join('')}</tbody>
    </table>${rows.length ? '' : '<p class="tbl__empty">Записей пока нет.</p>'}</div>`;
  const paid = invoices.filter(i => i.status === 'paid');
  let body;
  switch (key) {
    case 'home': {
      const open = invoices.filter(i => i.status === 'pending' || i.status === 'overdue');
      body = `<h2>К оплате · ${total(open)}</h2>` + table(['Счёт', 'Срок оплаты', 'Контрагент', 'Сумма'],
        open.map(i => [invoiceLink(i), date(i.due), esc(i.counterparty), money(i.amount)]))
        + `<p><a href="/app">Все счета (${invoices.length})</a></p>`;
      break;
    }
    case 'stamp':
      body = table(['Основание', 'За что', 'Документ'], paid.map(i =>
        [invoiceLink(i), esc(i.subject), 'Акт отправлен по почте']));
      break;
    case 'card':
      body = `<h2>Оплачено · ${total(paid)}</h2>` + table(['Счёт', 'Контрагент', 'Сумма', 'Статус'],
        paid.map(i => [invoiceLink(i), esc(i.counterparty), money(i.amount), badge(i.status)]));
      break;
    case 'users': {
      const parties = new Map();
      for (const i of invoices) {
        const party = i.inn + ' ' + i.counterparty;
        if (!parties.has(party)) parties.set(party, []);
        parties.get(party).push(i);
      }
      body = table(['Организация', 'УНП', 'Счета'], [...parties.values()].map(rows =>
        [esc(rows[0].counterparty), esc(rows[0].inn), rows.map(invoiceLink).join(', ')]));
      break;
    }
    case 'box':
      body = table(['Наименование', 'Количество', 'Цена', 'Счёт'], invoices.flatMap(i =>
        (i.lines || []).map(line => [esc(line.name), line.qty, money(line.price), invoiceLink(i)])));
      break;
    case 'chart':
      body = `<h2>Сводка по статусам</h2>` + table(['Статус', 'Документов', 'Сумма'], Object.keys(STATUS).map(status => {
        const rows = invoices.filter(i => i.status === status);
        return [badge(status), rows.length, total(rows)];
      }));
      break;
    case 'cog':
      body = `<section class="card"><h2>Вид таблиц</h2>
        <label><input type="checkbox" id="compact"> Компактные строки</label>
        <p>Настройка действует в этой вкладке до её закрытия.</p></section>`;
      break;
    case 'help':
      body = `<section class="card"><h2>Как работать со счетами</h2>
        <p>Введите номер, название организации или назначение в строке поиска и нажмите Enter.</p>
        <p>Чтобы выгрузить часть списка, выберите статус и нажмите «Скачать CSV». Для печати одного счёта откройте его по номеру и нажмите «PDF».</p>
        <p>В пробном кабинете новый счёт можно распечатать без регистрации документа. Письмо для отправки вы готовите в карточке счёта.</p></section>`;
      break;
  }
  const inner = `<div class="ph"><h1>${title}</h1></div><div class="section-body">${body}</div>`;
  return page({ title, body: shell(user, inner, key) });
}

function draftView(user) {
  const inner = `<div class="ph"><h1>Новый счёт</h1></div>
  <div class="section-body">
    <p>Пробный счёт можно распечатать или сохранить в PDF. В реестре он не появится.</p>
    <form id="draft" class="card">
      <label class="field">Контрагент<input name="party" maxlength="120" required></label>
      <label class="field">Назначение<input name="subject" maxlength="200" required></label>
      <label class="field">Сумма в BYN<input name="sum" type="number" min="0.01" step="0.01" max="9999999.99" required></label>
      <div class="ph__act"><button class="btn">Подготовить счёт</button><a class="btn btn--ghost" href="/app">К списку</a></div>
    </form>
    <section class="card paper" id="draft-preview" hidden>
      <h2>Счёт на оплату · черновик</h2><p>${esc(user.display || user.login)}</p>
      <dl class="dl"><dt>Контрагент</dt><dd></dd><dt>Назначение</dt><dd></dd><dt>Итого к оплате</dt><dd></dd></dl>
      <button class="btn" type="button" id="pdf">PDF</button>
    </section>
  </div>
  <script>
  (function () {
    var form = document.getElementById('draft'), preview = document.getElementById('draft-preview');
    form.oninput = function () { preview.hidden = true; };
    form.onsubmit = function (event) {
      event.preventDefault();
      var values = [form.elements.party.value, form.elements.subject.value,
        form.elements.sum.valueAsNumber.toLocaleString('ru-RU', {minimumFractionDigits: 2}) + ' BYN'];
      preview.querySelectorAll('dd').forEach(function (dd, index) { dd.textContent = values[index]; });
      preview.hidden = false;
      preview.scrollIntoView({block: 'nearest'});
    };
    document.getElementById('pdf').onclick = function () { window.print(); };
  })();
  </script>`;
  return page({ title: 'Новый счёт', body: shell(user, inner) });
}

function appView({ user, invoices, section }) {
  if (section === 'draft') return draftView(user);
  const selected = sections.find(([key]) => key === section);
  if (selected && section !== 'doc') return sectionView(user, invoices, selected);
  const sum = (pred) => invoices.filter(pred).reduce((a, i) => a + i.amount, 0);
  const isOpen = (i) => i.status === 'pending' || i.status === 'overdue';
  const toPay = sum(isOpen);
  const paid = sum((i) => i.status === 'paid');
  const openN = invoices.filter(isOpen).length;
  const count = (s) => invoices.filter((i) => i.status === s).length;

  // Calendar marks for this cabinet's documents, over the three months starting at the
  // earliest issue date.
  const marks = new Map();
  const mark = (iso, kind, label) => { if (iso) marks.set(iso, [...(marks.get(iso) || []), { kind, label }]); };
  invoices.forEach((i) => {
    mark(i.issued, 'issued', `${i.number}: выставлен`);
    if (i.due) mark(i.due, i.status === 'paid' ? 'paid' : 'due', `${i.number}: ${i.status === 'paid' ? 'оплачен' : 'оплатить до'} ${date(i.due)}`);
  });
  const firstIso = invoices.map((i) => i.issued).filter(Boolean).sort()[0];
  const t = new Date();
  const sy = firstIso ? Number(firstIso.slice(0, 4)) : t.getFullYear();
  const sm = firstIso ? Number(firstIso.slice(5, 7)) - 1 : t.getMonth();
  addTaxMarks(marks, sy, sm);
  const strip = quarterStrip({ year: sy, month: sm, marks });

  const tabs = [['all', 'Все', invoices.length], ['draft', 'Черновики', count('draft')],
    ['pending', 'Ожидают оплаты', count('pending')], ['paid', 'Оплачены', count('paid')],
    ['overdue', 'Просрочены', count('overdue')]]
    .map(([k, l, n], i) => `<button type="button" class="tab${i === 0 ? ' on' : ''}" data-f="${k}">${l}<span>${n}</span></button>`).join('');

  const rows = invoices.map((i) => `
        <tr data-status="${esc(i.status)}">
          <td class="amt" data-label="Сумма">${money(i.amount)}</td>
          <td data-label="Статус">${badge(i.status)}</td>
          <td class="num" data-label="Номер"><a href="/app/invoice/${esc(i.id)}">${esc(i.number)}</a></td>
          <td class="subj" data-label="Назначение"><a href="/app/invoice/${esc(i.id)}">${esc(i.subject)}</a></td>
          <td data-label="Контрагент">${esc(i.counterparty)}</td>
          <td class="date" data-label="Выставлен">${date(i.issued)}</td>
          <td class="date" data-label="Оплатить до">${i.due ? date(i.due) : '—'}</td>
        </tr>`).join('');

  const inner = `
<div class="ph">
  <h1>Счета</h1>
  <div class="ph__act">
    <button class="btn btn--ghost" type="button" id="export">${ic('download')}<span>Скачать CSV</span></button>
    <a class="btn" href="/app?section=draft">${ic('plus')}<span>Новый счёт</span></a>
  </div>
</div>

<section class="quarter" aria-label="Календарь квартала">
  <p class="quarter__line"><span>К оплате <b>${money(toPay)}</b> · ${openN} ${plural(openN, 'счёт', 'счёта', 'счетов')}</span><span>Оплачено <b class="ok">${money(paid)}</b></span><span>Документов в кабинете: ${invoices.length}</span></p>
  ${strip}
</section>

<div class="tabs" role="tablist" aria-label="Статус">${tabs}</div>
<div class="tblwrap">
  <table class="tbl" id="tbl">
    <thead>
      <tr><th class="amt">Сумма</th><th>Статус</th><th>Номер</th><th>Назначение</th><th>Контрагент</th><th>Выставлен</th><th>Оплатить до</th></tr>
    </thead>
    <tbody>${rows}</tbody>
  </table>
  <p class="tbl__empty" id="empty" role="status" hidden>Счета не найдены.</p>
</div>

<script>
(function () {
  var rows = document.querySelectorAll('#tbl tbody tr'), tabs = document.querySelectorAll('.tab');
  var q = document.getElementById('q'), empty = document.getElementById('empty'), f = 'all';
  function apply() {
    var v = q.value.trim().toLowerCase(), shown = 0;
    rows.forEach(function (r) {
      var ok = (f === 'all' || r.getAttribute('data-status') === f) && (!v || r.textContent.toLowerCase().indexOf(v) >= 0);
      r.hidden = !ok; if (ok) shown++;
    });
    empty.hidden = shown > 0;
  }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      f = t.getAttribute('data-f');
      tabs.forEach(function (x) { x.classList.toggle('on', x === t); });
      apply();
    });
  });
  q.addEventListener('input', apply);
  q.value = new URLSearchParams(location.search).get('q') || '';
  apply();
  var ex = document.getElementById('export');
  if (ex) ex.addEventListener('click', function () {
    var head = Array.from(document.querySelectorAll('#tbl th'), function (th) { return th.textContent; });
    var out = [head];
    rows.forEach(function (r) {
      if (r.hidden) return;
      var line = [];
      r.querySelectorAll('td').forEach(function (c) { line.push(c.textContent.trim()); });
      out.push(line);
    });
    var csv = '﻿' + out.map(function (ln) {
      return ln.map(function (v) { return '"' + String(v).replace(/"/g, '""') + '"'; }).join(';');
    }).join('\\r\\n');
    var a = document.createElement('a');
    a.href = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    a.download = 'scheta.csv';
    document.body.appendChild(a); a.click(); a.remove();
    setTimeout(function () { URL.revokeObjectURL(a.href); }, 1000);
  });
})();
</script>`;
  return page({ title: 'Счета', body: shell(user, inner) });
}

function invoiceSummaryView({ user, inv }) {
  const inner = `<nav class="crumbs"><a href="/app">Счета</a><span>/</span><span>Реквизиты ${esc(inv.number)}</span></nav><div class="ig"><section class="card"><h1>Реквизиты документа-основания</h1><dl class="dl"><dt>Номер</dt><dd>${esc(inv.number)}</dd><dt>Организация</dt><dd>${esc(inv.ownerName)}</dd><dt>Период и назначение</dt><dd>${esc(inv.subject)}</dd><dt>Выставлен</dt><dd>${date(inv.issued)}</dd></dl><p>Внутреннее примечание в открытые реквизиты не входит.</p><p><a class="doclink" href="/app/invoice/${esc(inv.id)}">Открыть полную карточку объекта</a></p></section></div>`;
  return page({ title: 'Реквизиты ' + inv.number, body: shell(user, inner) });
}

function invoiceView({ user, inv, relatedNumber }) {
  const mine = inv.owner === user.login;
  const lines = Array.isArray(inv.lines) && inv.lines.length ? inv.lines : null;
  const linesHtml = lines ? `
      <table class="lines">
        <thead><tr><th>№</th><th>Наименование</th><th class="r">Кол-во</th><th class="r">Цена</th><th class="r">Сумма</th></tr></thead>
        <tbody>${lines.map((l, n) => `
          <tr><td>${n + 1}</td><td>${esc(l.name)}</td><td class="r">${l.qty}</td><td class="r">${money(l.price)}</td><td class="r">${money(l.price * l.qty)}</td></tr>`).join('')}
        </tbody>
      </table>` : `
      <p class="paper__empty">Позиции не указаны.</p>`;

  const related = inv.related ? `
        <dt>Основание</dt>
        <dd><a class="doclink" href="/app/invoice/${esc(inv.related)}/summary">${ic('link', 14)}${esc(relatedNumber || inv.related)}</a></dd>` : '';

  const history = [`<li><b>Счёт создан</b><span>${date(inv.issued)}</span></li>`];
  if (inv.status !== 'draft') history.push(`<li><b>Отправлен контрагенту</b><span>${date(inv.issued)}</span></li>`);
  if (inv.status === 'paid') history.push(`<li class="ok"><b>Оплата получена</b><span>до ${date(inv.due)}</span></li>`);

  const inner = `
<nav class="crumbs" aria-label="Навигация"><a href="/app">Счета</a><span>/</span><span>${esc(inv.number)}</span></nav>
<div class="ih">
  <div>
    <p class="ih__kind">Счёт на оплату</p>
    <h1>${money(inv.amount)} ${badge(inv.status)}</h1>
    <p class="ih__sub">${esc(inv.number)} · ${esc(inv.subject)}</p>
  </div>
  <div class="ih__act">
    <button class="btn btn--ghost" type="button" id="pdf">${ic('download')}<span>PDF</span></button>
    ${mine ? `<button class="btn btn--ghost" type="button" id="compose">${ic('send')}<span>Подготовить письмо</span></button>` : ''}
  </div>
</div>

<div class="ig">
  <div class="ig__main">
    <section class="card">
      <h2>Сведения</h2>
      <dl class="dl">
        <dt>Кабинет</dt><dd>${esc(inv.ownerName)}${mine ? ' <span class="you">ваш кабинет</span>' : ''}</dd>
        <dt>Контрагент</dt><dd>${esc(inv.counterparty)}</dd>
        <dt>УНП контрагента</dt><dd class="mono">${esc(inv.inn)}</dd>
        <dt>Выставлен</dt><dd>${date(inv.issued)}</dd>
        <dt>Оплатить до</dt><dd>${inv.due ? date(inv.due) : '—'}</dd>
        ${related}
        <dt>Системный ID</dt><dd class="mono muted">${esc(inv.id)}</dd>
      </dl>
    </section>

    <section class="card paper" aria-label="Печатная форма">
      <div class="paper__head">
        <div><b>Счёт на оплату № ${esc(inv.number)}</b><span>от ${date(inv.issued)}</span></div>
        <span class="paper__brand">${MARK}</span>
      </div>
      <dl class="paper__parties">
        <dt>Кабинет</dt><dd>${esc(inv.ownerName)}</dd>
        <dt>Контрагент</dt><dd>${esc(inv.counterparty)}, УНП ${esc(inv.inn)}</dd>
        <dt>Назначение</dt><dd>${esc(inv.subject)}</dd>
        ${inv.related ? `<dt>Основание</dt><dd>${esc(relatedNumber || inv.related)}</dd>` : ''}
      </dl>
      <div class="paper__lines">${linesHtml}</div>
      <div class="paper__total"><span>Итого к оплате</span><b>${money(inv.amount)}</b></div>
      <p class="paper__vat">Без НДС (упрощённая система налогообложения).</p>
    </section>
  </div>

  <aside class="ig__side">
    <section class="card memo">
      <h2>${ic('lock', 14)}Внутреннее примечание</h2>
      <div class="memo__text">${esc(inv.memo || '—')}</div>
    </section>
    <section class="card">
      <h2>История</h2>
      <ol class="tl">${history.join('')}</ol>
    </section>
  </aside>
</div>
${mine ? `<dialog class="card letter" aria-labelledby="letter-title">
  <h2 id="letter-title">Письмо контрагенту</h2>
  <p>Скопируйте текст в почтовый клиент и приложите PDF. Кабинет не отправляет письма автоматически.</p>
  <textarea readonly aria-label="Текст письма" rows="6">Здравствуйте!

Направляем счёт № ${esc(inv.number)} от ${date(inv.issued)} на сумму ${money(inv.amount)}.
Назначение платежа — ${esc(inv.subject)}.</textarea>
  <form method="dialog"><button class="btn">Закрыть</button></form>
</dialog>` : ''}
<script>
document.getElementById('pdf').onclick = function () { window.print(); };
var compose = document.getElementById('compose');
if (compose) compose.onclick = function () {
  var dialog = document.querySelector('.letter');
  dialog.showModal();
  dialog.querySelector('textarea').select();
};
</script>`;
  return page({ title: inv.number, body: shell(user, inner) });
}

function stateView({ code, title, text, ctaHref = '/app', ctaText = 'На главную', user = null }) {
  const box = `
<div class="state">
  <p class="state__code">Ошибка ${esc(code)}</p>
  <h1>${esc(title)}</h1>
  <p>${esc(text)}</p>
  <a class="btn" href="${esc(ctaHref)}">${esc(ctaText)}</a>
</div>`;
  if (user) return page({ title, body: shell(user, box) });
  return page({ title, body: `<header class="auth-top"><a class="brand" href="/">${MARK}<span>Сальдо</span></a></header>${box}`, bodyClass: 'is-auth' });
}

module.exports = { esc, rub, money, page, authView, appView, invoiceView, invoiceSummaryView, stateView, FAVICON };
