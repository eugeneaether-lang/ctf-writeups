'use strict';
// Server-rendered views for «Проводник». Plain template literals, auto-escaped.

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Inline SVG favicon: a navy tile with a manila card whose corner is cut.
const FAVICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
  '<rect width="32" height="32" rx="6" fill="#1d2b4f"/>' +
  '<path d="M10 7h15v18H7V10z" fill="#e9dcb4"/>' +
  '<rect x="11" y="15" width="2.4" height="4.5" fill="#1d2b4f"/>' +
  '<rect x="16" y="11" width="2.4" height="4.5" fill="#1d2b4f"/>' +
  '<rect x="21" y="17" width="2.4" height="4.5" fill="#1d2b4f"/></svg>';

const MARK = `<svg class="mark__glyph" viewBox="0 0 28 28" aria-hidden="true">
  <path d="M8.5 5H23v18H5V8.5z" fill="currentColor"/>
  <rect x="9.5" y="13" width="2.2" height="4.2" class="mark__hole"/>
  <rect x="13.9" y="9.5" width="2.2" height="4.2" class="mark__hole"/>
  <rect x="18.3" y="15" width="2.2" height="4.2" class="mark__hole"/></svg>`;

function page({ title, body, bodyClass = '' }) {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} · Проводник</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/public/fonts/fira-sans-cyrillic-400-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/public/app.css?v=4.1.3">
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${body}
</body>
</html>`;
}

const LABELS = {
  app: 'Рабочий стол', profile: 'Профиль', files: 'Файлы', console: 'Служебная консоль',
};
const ABOUT = {
  app: 'Расписание занятий и объявления деканата.',
  profile: 'Учётная запись и контакты Центра ИТ.',
  files: 'Памятки и расписание учебной группы.',
};
// Columns printed on every ticket, in the order the card was designed with.
const AUD_COLUMNS = ['app', 'profile', 'files', 'console'];

function bar(user, catalogue = false) {
  const right = user
    ? `<nav class="bar__nav" aria-label="Разделы">
        <a href="/app"${catalogue ? ' class="is-current" aria-current="page"' : ''}>Сервисы</a>
        <a href="/app#ticket">Мой билет</a>
      </nav>
      <div class="bar__user">
        <span class="bar__login">${esc(user)}</span>
        <a class="bar__out" href="/logout">Выйти</a>
      </div>`
    : `<a class="bar__help" href="/#help">Помощь со входом</a>`;
  return `
<header class="bar">
  <div class="bar__in">
    <a class="mark" href="${user ? '/app' : '/'}">${MARK}
      <span class="mark__name">Проводник</span>
      <span class="mark__org">Единый вход БГУИР</span>
    </a>
    ${right}
  </div>
</header>`;
}

function footer() {
  return `
<footer class="foot">
  <div class="foot__in">
    <span>© 2026 Центр информационных технологий БГУИР</span>
    <span>Проводник 4.1</span>
    <span>Поддержка: корп. 1, ауд. 109 · вн. 21-40</span>
  </div>
</footer>`;
}

/**
 * The service ticket drawn as a punched card. `aud` is whatever the verified ticket says;
 * the matching column is punched, unknown audiences punch nothing.
 */
function ticketCard({ sub, aud }) {
  const cols = AUD_COLUMNS.map((c) =>
    `<span class="tk__col${c === aud ? ' is-punched' : ''}"><span class="tk__hole"></span><span class="tk__lbl">${esc(c)}</span></span>`
  ).join('');
  const digits = Array.from({ length: 24 }, (_, i) => `<span>${(i + 1) % 10}</span>`).join('');
  return `
<figure class="tk${sub ? '' : ' is-blank'}">
  <div class="tk__card">
    <div class="tk__head">
      <span>БГУИР · служебный билет</span>
      <span class="tk__no">ПР-4</span>
    </div>
    <dl class="tk__fields">
      <div><dt>Владелец</dt><dd${sub ? '' : ' class="is-empty"'}>${sub ? esc(sub) : '—'}</dd></div>
      <div><dt>Аудитория</dt><dd${aud ? '' : ' class="is-empty"'}>${aud ? `${esc(aud)} · ${esc(LABELS[aud] || 'Неизвестный сервис')}` : '—'}</dd></div>
      <div><dt>Выдал</dt><dd>provodnik</dd></div>
      <div><dt>Срок</dt><dd>5 мин</dd></div>
    </dl>
    <div class="tk__aud" aria-label="Пробитая аудитория: ${aud ? esc(aud) : 'нет'}">${cols}</div>
    <div class="tk__digits" aria-hidden="true">${digits}</div>
  </div>
</figure>`;
}

function loginView({ next = '/app', error = '' } = {}) {
  const body = `
${bar(null)}
<main class="signin">
  <section class="signin__form">
    <h1>Вход в сервисы университета</h1>

    ${error ? `<div class="alert" role="alert">${esc(error)}</div>` : ''}

    <form method="post" action="/login" autocomplete="off" class="form">
      <input type="hidden" name="next" value="${esc(next)}">
      <div class="field">
        <label for="l">Логин</label>
        <input id="l" name="login" placeholder="i.savenko" required maxlength="32" autocapitalize="none" spellcheck="false">
      </div>
      <div class="field">
        <label for="p">Пароль</label>
        <input id="p" name="password" type="password" required maxlength="128">
      </div>
      <button class="btn" type="submit">Войти</button>
    </form>
    <p class="note">При первом входе выберите логин и пароль для этого портала.</p>
  </section>

  <aside class="signin__dest" aria-label="Куда ведёт вход">
    <p class="dest__label">После входа вы вернётесь в</p>
    <p class="dest__path"><code>${esc(next)}</code></p>
    ${ticketCard({ sub: '', aud: '' })}
  </aside>
</main>

<section class="help" id="help">
  <h2>Не получается войти</h2>
  <dl>
    <div><dt>Забыли пароль</dt><dd>Сброс — в Центре ИТ с документом, корп. 1, ауд. 109, пн–пт 9:00–17:00.</dd></div>
  </dl>
</section>
${footer()}`;
  return page({ title: 'Вход', body, bodyClass: 'is-signin' });
}

function chrome(user, inner, catalogue = false) {
  return `${bar(user, catalogue)}
<main class="work">${inner}</main>
${footer()}`;
}

function appView({ user, aud, services }) {
  const rows = services.map((s) => `
      <li class="svc">
        <a class="svc__link" href="${s === 'app' ? '/app?view=desktop' : '/?next=/' + esc(s)}">
          <span class="svc__name">${esc(LABELS[s] || s)}</span>
          <span class="svc__about">${esc(ABOUT[s] || '')}</span>
          <code class="svc__path">/${esc(s)}</code>
          <span class="svc__go">Открыть</span>
        </a>
      </li>`).join('');

  const inner = `
  <div class="work__head">
    <h1>Сервисы</h1>
    <p class="muted">Вы вошли как <b>${esc(user)}</b>. Билет действует пять минут — после этого Проводник попросит войти снова.</p>
  </div>

  <div class="work__grid">
    <section class="panel" aria-labelledby="svc-h">
      <h2 id="svc-h">Доступные сервисы</h2>
      <ul class="svclist">${rows}
      </ul>
      <a class="svc-locked" href="/console">
        <svg viewBox="0 0 20 20" aria-hidden="true"><path d="M6 9V7a4 4 0 0 1 8 0v2" fill="none" stroke="currentColor" stroke-width="1.6"/><rect x="4" y="9" width="12" height="8" rx="1.5" fill="currentColor"/></svg>
        <span class="svc__name">${esc(LABELS.console)}</span>
        <span class="svc__about">Для сотрудников Центра ИТ</span>
        <code class="svc__path">/console</code>
      </a>
    </section>

    <section class="panel panel--ticket" id="ticket" aria-labelledby="tk-h">
      <h2 id="tk-h">Ваш служебный билет</h2>
      ${ticketCard({ sub: user, aud })}
    </section>
  </div>`;
  return page({ title: 'Сервисы', body: chrome(user, inner, true) });
}

const timetable = [
  '09:00 · Дискретная математика · ауд. 301',
  '10:35 · Компьютерные сети · ауд. 214',
  '12:10 · Английский язык · ауд. 408',
];
const notice = 'В понедельник занятие по компьютерным сетям перенесено в аудиторию 214. Возьмите с собой лабораторные журналы.';

function serviceView({ service, user, aud }) {
  const title = LABELS[service];
  let content;
  if (service === 'profile') {
    content = `<h2>Учётная запись</h2>
      <p>Логин в сервисах университета</p><b>${esc(user)}</b>
      <p>Для изменения данных или восстановления пароля обратитесь в Центр ИТ с документом.</p>
      <p class="muted">Корпус 1, ауд. 109 · пн–пт 9:00–17:00 · вн. 21-40</p>`;
  } else if (service === 'files') {
    const files = [
      ['monday.txt', 'Расписание на понедельник', timetable.join('\n')],
      ['networks.txt', 'Памятка по компьютерным сетям', notice],
    ];
    content = `<h2>Материалы группы</h2><ul class="svclist">${files.map(([name, label, text]) =>
      `<li class="svc"><a class="svc__link" download="${name}" href="data:text/plain;charset=utf-8,${encodeURIComponent(text)}">
        <span class="svc__name">${label}</span><span class="svc__about">${name}</span>
        <span class="svc__go">Скачать</span></a></li>`).join('')}</ul>`;
  } else {
    content = `<h2>Понедельник</h2>${timetable.map(line => `<p>${line}</p>`).join('')}
      <h2>Объявление деканата</h2><p>${notice}</p>`;
  }
  const inner = `<div class="work__head"><h1>${title}</h1></div>
    <div class="work__grid">
      <section class="panel service">${content}<p><a href="/app">Вернуться к сервисам</a></p></section>
      <section class="panel panel--ticket" id="ticket"><h2>Ваш служебный билет</h2>${ticketCard({ sub: user, aud })}</section>
    </div>`;
  return page({ title, body: chrome(user, inner) });
}

function consoleView({ user, flag }) {
  const inner = `
  <div class="work__head">
    <h1>Служебная консоль</h1>
  </div>

  <div class="work__grid">
    <section class="panel panel--key" aria-labelledby="key-h">
      <h2 id="key-h">Мастер-ключ периметра</h2>
      <p class="muted">Ключ открывает служебные интерфейсы всех сервисов за Проводником. Не пересылайте его и не храните в открытом виде.</p>
      <div class="key"><span class="flag">${esc(flag)}</span></div>
      <p class="note">Каждое открытие консоли записывается в журнал Центра ИТ.</p>
    </section>
    <section class="panel panel--ticket" aria-label="Предъявленный билет">
      <h2>Предъявленный билет</h2>
      ${ticketCard({ sub: user, aud: 'console' })}
    </section>
  </div>`;
  return page({ title: 'Консоль', body: chrome(user, inner) });
}

function forbiddenView({ user, aud }) {
  const inner = `
  <div class="work__head">
    <h1>Служебная консоль</h1>
  </div>

  <div class="work__grid">
    <section class="panel">
      <h2>Доступ закрыт</h2>
      <a class="btn btn--ghost" href="/app">Вернуться к сервисам</a>
    </section>
    <section class="panel panel--ticket" aria-label="Ваш билет">
      <h2>Ваш билет</h2>
      ${ticketCard({ sub: user, aud })}
    </section>
  </div>`;
  return page({ title: 'Доступ закрыт', body: chrome(user, inner) });
}

function stateView({ code, title, text, ctaHref = '/', ctaText = 'На главную' }) {
  const body = `
${bar(null)}
<main class="state">
  <p class="state__code">${esc(code)}</p>
  <h1>${esc(title)}</h1>
  <p>${esc(text)}</p>
  <a class="btn" href="${esc(ctaHref)}">${esc(ctaText)}</a>
</main>
${footer()}`;
  return page({ title, body, bodyClass: 'is-state' });
}

module.exports = { esc, page, loginView, appView, serviceView, consoleView, forbiddenView, stateView, FAVICON };
