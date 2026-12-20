'use strict';
// Server-rendered views for «Ковчег». Plain template literals, no client framework.

function esc(s) {
  return String(s == null ? '' : s).replace(/[&<>"']/g, (c) => (
    { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]
  ));
}

// Inline SVG favicon: a paper leaf held by a tomato magnet.
const FAVICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
  '<rect width="32" height="32" rx="7" fill="#eef1f4"/>' +
  '<rect x="8" y="8" width="16" height="18" rx="1.5" fill="#fff" stroke="#c9d0d8"/>' +
  '<path d="M11.5 15h9M11.5 18.5h9M11.5 22h6" stroke="#9aa4b0" stroke-width="1.4" stroke-linecap="round"/>' +
  '<circle cx="16" cy="8.5" r="4.2" fill="#e0472f"/></svg>';

const ASSET_V = '1.5.5';

// Line icons (24px grid, stroked with currentColor).
const ICONS = {
  notes: '<path d="M6 3h9l4 4v14H6z"/><path d="M14 3v5h5"/><path d="M9 13h6M9 17h4"/>',
  star: '<path d="M12 3.6l2.6 5.2 5.8.9-4.2 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8-4.2-4.1 5.8-.9z"/>',
  archive: '<rect x="3" y="4" width="18" height="4" rx="1"/><path d="M5 8v11a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V8M10 12h4"/>',
  trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13"/>',
  hash: '<path d="M5 9h14M5 15h14M10 3 8 21M16 3l-2 18"/>',
  search: '<circle cx="11" cy="11" r="7"/><path d="m20 20-3.5-3.5"/>',
  pen: '<path d="M12 20h9"/><path d="M16.5 3.5a2.1 2.1 0 0 1 3 3L7 19l-4 1 1-4z"/>',
  key: '<circle cx="8" cy="15" r="4"/><path d="m11 12 9-9M17 6l3 3"/>',
  shield: '<path d="M12 3l7 3v5c0 5-3.5 8.5-7 10-3.5-1.5-7-5-7-10V6z"/>',
  logout: '<path d="M9 21H5a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h4M16 17l5-5-5-5M21 12H9"/>',
  bold: '<path d="M7 5h6a3.5 3.5 0 0 1 0 7H7zM7 12h7a3.5 3.5 0 0 1 0 7H7z"/>',
  italic: '<path d="M19 4h-9M14 20H5M15 4 9 20"/>',
  list: '<path d="M9 6h11M9 12h11M9 18h11M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
  check: '<rect x="3" y="3" width="18" height="18" rx="3"/><path d="m8 12 3 3 5-6"/>',
  link: '<path d="M10 14a4 4 0 0 0 5.7 0l3-3a4 4 0 0 0-5.7-5.7l-1 1M14 10a4 4 0 0 0-5.7 0l-3 3a4 4 0 0 0 5.7 5.7l1-1"/>',
  share: '<path d="M4 12v7a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-7M16 6l-4-4-4 4M12 2v13"/>',
  more: '<circle cx="5" cy="12" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="19" cy="12" r="1"/>',
  copy: '<rect x="9" y="9" width="12" height="12" rx="2"/><path d="M5 15H4a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1h10a1 1 0 0 1 1 1v1"/>',
  x: '<path d="M6 6l12 12M18 6 6 18"/>',
  users: '<circle cx="9" cy="8" r="4"/><path d="M2 21a7 7 0 0 1 14 0M16 4a4 4 0 0 1 0 8M22 21a7 7 0 0 0-5-6.7"/>',
  db: '<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 1.7 3.6 3 8 3s8-1.3 8-3V5M4 12c0 1.7 3.6 3 8 3s8-1.3 8-3"/>',
  log: '<path d="M3 12h4l3 8 4-16 3 8h4"/>',
  sliders: '<path d="M4 6h10M18 6h2M4 12h4M12 12h8M4 18h12"/><circle cx="16" cy="6" r="2"/><circle cx="10" cy="12" r="2"/><circle cx="18" cy="18" r="2"/>',
  grid: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
  back: '<path d="M19 12H5M12 19l-7-7 7-7"/>',
};
const ic = (name, size = 16) =>
  `<svg class="i" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="currentColor" ` +
  `stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${ICONS[name]}</svg>`;

const MARK = '<svg class="mark" viewBox="0 0 32 32" aria-hidden="true">' +
  '<rect x="7" y="7" width="18" height="21" rx="2" class="mark__leaf"/>' +
  '<path d="M11 15h10M11 19h10M11 23h6" class="mark__lines"/>' +
  '<circle cx="16" cy="7.5" r="5" class="mark__magnet"/></svg>';

function page({ title, body, bodyClass = '' }) {
  return `<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(title)} — Ковчег</title>
<link rel="icon" href="/favicon.svg" type="image/svg+xml">
<link rel="preload" href="/public/fonts/manrope-cyrillic-wght-normal.woff2" as="font" type="font/woff2" crossorigin>
<link rel="stylesheet" href="/public/app.css?v=${ASSET_V}">
</head>
<body${bodyClass ? ` class="${bodyClass}"` : ''}>
${body}
</body>
</html>`;
}

// --- notebooks and their magnets ---------------------------------------------------
const TAGS = [
  ['быт', 4], ['рецепты', 3], ['работа', 7], ['идеи', 5], ['цитаты', 2], ['календарь', 3], ['техника', 2],
];

const MAGNET = {
  'быт': 'grass', 'рецепты': 'tomato', 'работа': 'cobalt', 'идеи': 'mustard',
  'цитаты': 'slate', 'календарь': 'tangerine', 'техника': 'teal',
};
const magnetOf = (tag) => MAGNET[tag] || 'slate';

// `b` is trusted, hand-written markup (static seed content, never user input).
const NOTES = [
  { c: 'КВ-2409-017', t: 'Список на дачу', tags: ['быт'], d: '09.04.2026', time: '21:14', pinned: true,
    p: 'Семена томатов, рассада перца, починить калитку, докрасить забор со стороны сада.',
    b: `<ul class="todo">
      <li class="done">Семена томатов — «Бычье сердце» и черри</li>
      <li class="done">Рассада перца, 12 шт. (рынок на Ждановичах, по субботам)</li>
      <li>Починить калитку — петли 100 мм, два комплекта</li>
      <li>Докрасить забор со стороны сада, краски осталось на один слой</li>
      <li>Заказать грунт, 2 м³ — спросить у Сергея телефон водителя</li>
    </ul>
    <p>Приехать лучше в пятницу вечером, в субботу обещают дождь.</p>` },
  { c: 'КВ-2409-041', t: 'Хлеб на закваске', tags: ['рецепты'], d: '11.04.2026', time: '08:02',
    p: 'Закваска 100 г, вода 350 г, мука 500 г, соль 10 г. Автолиз 40 минут…',
    b: `<p><b>Закваска</b> 100 г · <b>вода</b> 350 г · <b>мука</b> 500 г (из них 50 г цельнозерновой) · <b>соль</b> 10 г.</p>
    <ol>
      <li>Автолиз муки с водой — 40 минут.</li>
      <li>Добавить закваску и соль, промять.</li>
      <li>Три складывания с интервалом 30 минут.</li>
      <li>Сформовать, расстойка в холодильнике до утра.</li>
      <li>Духовка 250 °C с крышкой 20 минут, без крышки ещё 20–25.</li>
    </ol>
    <p>В прошлый раз корка подгорела снизу — ставить на решётку повыше.</p>` },
  { c: 'КВ-2408-006', t: 'Идея приложения', tags: ['работа', 'идеи'], d: '28.03.2026', time: '23:40',
    p: 'Трекер прочитанных книг с экспортом цитат. Свести заметки из блокнотов…',
    b: `<p>Трекер прочитанных книг с экспортом цитат. Свести воедино заметки из бумажных блокнотов и телефона.</p>
    <ul>
      <li>фото страницы → распознавание → цитата с номером страницы</li>
      <li>экспорт в Markdown и в Ковчег</li>
      <li>полка «брошено на середине», без осуждения</li>
    </ul>
    <p>Показать Марине до конца апреля.</p>` },
  { c: 'КВ-2408-118', t: 'Выписка, Борхес', tags: ['цитаты'], d: '22.03.2026', time: '15:27',
    p: '«Я всегда представлял себе рай в виде библиотеки». Уточнить источник…',
    b: `<blockquote>«Я всегда представлял себе рай в виде библиотеки».</blockquote>
    <p>Уточнить точный источник и год — кажется, из интервью, а не из «Вымышленных историй».</p>` },
  { c: 'КВ-2407-052', t: 'Встреча с Мариной', tags: ['календарь'], d: '14.03.2026', time: '10:15',
    p: 'Четверг, 15:00, кофейня на Немиге. Обсудить макеты и сроки…',
    b: `<p><b>Четверг, 15:00</b>, кофейня на Немиге.</p>
    <ul class="todo">
      <li>Обсудить макеты и сроки по второму этапу</li>
      <li>Забрать распечатки</li>
      <li>Вернуть «Имя розы»</li>
    </ul>` },
  { c: 'КВ-2407-090', t: 'Настроить бэкапы', tags: ['техника'], d: '09.03.2026', time: '19:51',
    p: 'Еженедельный дамп картотеки в архив. Проверить, что старые версии…',
    b: `<p>Еженедельный дамп картотеки в архив. Проверить, что старые версии не перезаписываются поверх новых.</p>
    <p>Хранить последние 8 копий, раз в месяц — копию на внешний диск.</p>` },
];

// --- auth --------------------------------------------------------------------------
function stuckNote(n, cls) {
  return `<div class="stuck ${cls}" aria-hidden="true">
      <span class="magnet magnet--${magnetOf(n.tags[0])}"></span>
      <p class="stuck__t">${esc(n.t)}</p>
      <p class="stuck__p">${esc(n.p)}</p>
    </div>`;
}

function authView({ mode = 'login', error = '', username = '' } = {}) {
  const isReg = mode === 'register';
  const action = isReg ? '/register' : '/login';

  const body = `
<header class="door__top">
  <a class="logo" href="/">${MARK}<span>Ковчег</span></a>
  <p class="door__promise">Заметки, которые не теряются</p>
</header>
<main class="door">
  ${stuckNote(NOTES[0], 'stuck--a')}
  ${stuckNote(NOTES[1], 'stuck--b')}
  <section class="leaf leaf--auth" aria-labelledby="auth-h">
    <span class="magnet magnet--tomato magnet--hold" aria-hidden="true"></span>
    <h1 id="auth-h">${isReg ? 'Создание аккаунта' : 'Вход в Ковчег'}</h1>
    <form class="form" method="post" action="${action}" autocomplete="off" novalidate>
      ${error ? `<div class="alert" role="alert">${esc(error)}</div>` : ''}
      <label class="field">
        <span>Логин</span>
        <input name="username" value="${esc(username)}" required maxlength="40" autocapitalize="off" spellcheck="false">
      </label>
      <label class="field">
        <span>Пароль</span>
        <input name="password" type="password" required maxlength="128">
        ${isReg ? '<small>Не короче 4 символов.</small>' : ''}
      </label>
      <button class="btn btn--block" type="submit">${isReg ? 'Создать аккаунт' : 'Войти'}</button>
    </form>
    <p class="leaf__switch">${isReg
    ? 'Уже есть аккаунт? <a href="/?mode=login">Войти</a>'
    : 'Впервые здесь? <a href="/?mode=register">Создать аккаунт</a>'}</p>
  </section>
  ${stuckNote(NOTES[4], 'stuck--c')}
  ${stuckNote(NOTES[3], 'stuck--d')}
</main>
<footer class="door__foot">© 2026 Ковчег · help@kovcheg.app</footer>`;
  return page({ title: isReg ? 'Регистрация' : 'Вход', body, bodyClass: 'is-auth' });
}

// --- notes -------------------------------------------------------------------------
// Per-user notebooks are now real: filtering by view/notebook, Archive/Trash, and in-memory
// create/edit all work (see server.js). User-entered content is rendered ESCAPED — only the
// hand-written seed notes carry trusted HTML. None of this touches the JWT/role solve path.

function textToHtml(t) {
  const safe = esc(t).replace(/\r\n?/g, '\n').trim();
  if (!safe) return '<p class="muted">Пустая заметка.</p>';
  // Interpret only the four toolbar shortcuts, always after escaping the text.
  const lines = safe.replace(/\*\*([^*\n]+)\*\*/g, '<strong>$1</strong>')
    .replace(/\*([^*\n]+)\*/g, '<em>$1</em>').split('\n');
  let html = '', block = '';
  for (const line of lines) {
    const next = !line ? '' : line.startsWith('- ') ? 'ul' : 'p';
    if (next !== block) {
      if (block) html += '</' + block + '>';
      if (next) html += '<' + next + '>';
      block = next;
    } else if (block === 'p') html += '<br>';
    html += block === 'ul' ? '<li>' + line.slice(2) + '</li>' : line;
  }
  return html + (block ? '</' + block + '>' : '');
}
function stripTags(html) {
  return String(html || '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim();
}
function bodyHtml(n) { return n.trusted ? n.html : textToHtml(n.text); }
function editableText(n) { return n.trusted ? stripTags(n.html) : (n.text || ''); }
function previewOf(n) {
  if (n.trusted && n.preview) return n.preview;
  const t = (n.text || '').replace(/\s+/g, ' ').trim();
  return t.length > 90 ? t.slice(0, 90) + '…' : t;
}

const VIEW_LABEL = {
  all: 'Все заметки', pinned: 'На дверце', archived: 'Архив', trashed: 'Корзина',
};
function viewQS(view, tag) {
  if (view === 'tag' && tag) return 'view=tag&tag=' + encodeURIComponent(tag);
  if (view && view !== 'all') return 'view=' + encodeURIComponent(view);
  return 'view=all';
}

function sidebar(ctx) {
  const { user, view, tag, counts, tagCounts } = ctx;
  const nav = (v, icon, label, count) => {
    const href = v === 'all' ? '/app' : '/app?view=' + v;
    const on = view === v && !(v === 'all' && tag);
    return `<a href="${href}"${on ? ' class="is-on" aria-current="page"' : ''}>${ic(icon)}<span>${label}</span>`
      + (count != null ? `<span class="n">${count}</span>` : '') + '</a>';
  };
  const books = TAGS.map(([t]) => {
    const c = tagCounts[t] || 0;
    const on = view === 'tag' && tag === t;
    return `<a class="nb nb--${magnetOf(t)}${on ? ' is-on' : ''}" href="/app?view=tag&tag=${encodeURIComponent(t)}">`
      + `<span>${esc(t)}</span><span class="n">${c}</span></a>`;
  }).join('');
  const initial = esc((user.name || '?').slice(0, 1).toUpperCase());
  return `
<aside class="side">
  <a class="logo logo--side" href="/app">${MARK}<span>Ковчег</span></a>
  <nav class="side__nav" aria-label="Разделы">
    ${nav('all', 'notes', 'Все заметки', counts.all)}
    ${nav('pinned', 'star', 'На дверце', counts.pinned)}
    ${nav('archived', 'archive', 'Архив', counts.archived)}
    ${nav('trashed', 'trash', 'Корзина', counts.trashed)}
  </nav>
  <p class="side__h">Блокноты</p>
  <nav class="side__books" aria-label="Блокноты">${books}</nav>
  <div class="side__foot">
    <div class="acct">
      <span class="av">${initial}</span>
      <span class="acct__name">${esc(user.name)}<small>${user.role === 'admin' ? 'администратор' : 'личный аккаунт'}</small></span>
    </div>
    <button type="button" class="side__btn" data-open="api">${ic('key')}<span>API-доступ</span></button>
    <a class="side__btn" href="/admin">${ic('shield')}<span>Резервные копии</span></a>
    <a class="side__btn" href="/logout">${ic('logout')}<span>Выйти</span></a>
  </div>
</aside>`;
}

function noteItem(n, on, from, editing) {
  return `
      <li><a href="/app?${from}&note=${encodeURIComponent(n.id)}#editor" class="item${on ? ' is-on' : ''}" data-note="${esc(n.id)}"${editing ? ` data-body="${esc(editableText(n))}"` : ''}>
        <span class="magnet magnet--sm magnet--${magnetOf(n.tags[0] || 'идеи')}" aria-hidden="true"></span>
        <span class="item__t">${esc(n.title)}${n.pinned && n.state === 'active' ? '<span class="item__pin">на дверце</span>' : ''}</span>
        <span class="item__p"><time>${esc(n.date || '')}</time> ${esc(previewOf(n))}</span>
      </a></li>`;
}

function actionForm(id, act, from, label, ghost = true) {
  return `<form method="post" action="/app/notes/${esc(id)}/action" class="af">`
    + `<input type="hidden" name="do" value="${act}">`
    + `<input type="hidden" name="from" value="${esc(from)}">`
    + `<button class="btn ${ghost ? 'btn--ghost ' : ''}btn--sm" type="submit">${esc(label)}</button></form>`;
}

function docActions(n, from) {
  let acts = '';
  if (n.state === 'active') {
    acts = actionForm(n.id, 'pin', from, n.pinned ? 'Снять с дверцы' : 'На дверцу')
      + `<a class="btn btn--ghost btn--sm" href="/app?${from}&note=${encodeURIComponent(n.id)}&edit=${encodeURIComponent(n.id)}">Редактировать</a>`
      + actionForm(n.id, 'archive', from, 'В архив')
      + actionForm(n.id, 'trash', from, 'В корзину');
  } else if (n.state === 'archived') {
    acts = actionForm(n.id, 'restore', from, 'Вернуть из архива')
      + actionForm(n.id, 'trash', from, 'В корзину');
  } else {
    acts = actionForm(n.id, 'restore', from, 'Восстановить')
      + actionForm(n.id, 'delete', from, 'Удалить навсегда');
  }
  return `<div class="doc__actions">${acts}</div>`;
}

function noteDoc(n, selId, from) {
  return `
    <article class="doc" data-note="${esc(n.id)}"${n.id === selId ? '' : ' hidden'}>
      <div class="doc__meta">
        <span>${esc(n.date || '')}${n.time ? ', ' + esc(n.time) : ''}</span>
        ${n.state === 'archived' ? '<span class="tag tag--slate">в архиве</span>' : ''}
        ${n.state === 'trashed' ? '<span class="tag tag--tomato">в корзине</span>' : ''}
        ${n.tags.map((t) => `<span class="tag tag--${magnetOf(t)}">${esc(t)}</span>`).join('')}
        <span class="doc__code">${esc(n.code || n.id)}</span>
      </div>
      <h1>${esc(n.title)}</h1>
      <div class="doc__body">${bodyHtml(n)}</div>
      ${docActions(n, from)}
    </article>`;
}

function toolbar() {
  const tools = [['bold', 'Жирный'], ['italic', 'Курсив'], ['list', 'Список'], ['check', 'Чек-лист']];
  return `<div class="editor__bar" role="group" aria-label="Форматирование">
    ${tools.map(([key, label]) => `<button class="icon-btn" type="button" data-format="${key}" title="${label}" aria-label="${label}">${ic(key)}</button>`).join('')}
  </div>`;
}

function editForm(n, from) {
  return `
    <form class="doc doc--edit" method="post" action="/app/notes/${esc(n.id)}/edit">
      <input type="hidden" name="from" value="${esc(from)}">
      <label class="field"><span>Заголовок</span>
        <input name="title" maxlength="120" value="${esc(n.title)}" required></label>
      ${toolbar()}
      <label class="field"><span>Текст заметки</span>
        <textarea name="body" rows="14" maxlength="8000">${esc(editableText(n))}</textarea></label>
      <div class="modal__actions">
        <a class="btn btn--ghost" href="/app?${from}&note=${encodeURIComponent(n.id)}">Отмена</a>
        <button class="btn" type="submit">Сохранить</button>
      </div>
    </form>`;
}

function emptyPane(view) {
  const heading = {
    all: 'Пока нет заметок', tag: 'Блокнот пуст', pinned: 'Нет закреплённых заметок',
    archived: 'Архив пуст', trashed: 'Корзина пуста',
  }[view] || 'Пока нет заметок';
  const action = view === 'all' || view === 'tag'
    ? '<button class="btn btn--sm" type="button" data-open="new">Создать заметку</button>'
    : '<a class="btn btn--ghost btn--sm" href="/app">Все заметки</a>';
  return `<div class="doc doc--empty"><h1>${heading}</h1><div class="doc__actions">${action}</div></div>`;
}

function appView(ctx) {
  const { user, token, notes, view, tag, counts } = ctx;
  const from = viewQS(view, tag);
  const sel = notes.find((n) => n.id === ctx.selId) || notes[0] || null;

  const items = notes.length
    ? notes.map((n) => noteItem(n, n.id === (ctx.editNote || sel).id, from, !!ctx.editNote)).join('')
    : `<li class="list-empty">Пусто.</li>`;

  let pane;
  if (ctx.editNote) pane = editForm(ctx.editNote, from);
  else if (sel) pane = notes.map((n) => noteDoc(n, sel.id, from)).join('');
  else pane = emptyPane(view);

  const label = view === 'tag' ? ('Блокнот: ' + (tag || '')) : (VIEW_LABEL[view] || 'Все заметки');
  const tagOptions = TAGS.map(([t]) => `<option value="${esc(t)}"${tag === t ? ' selected' : ''}>${esc(t)}</option>`).join('');

  const body = `
<div class="app">
  ${sidebar(ctx)}

  <section class="list" aria-label="Заметки">
    <div class="list__top">
      <label class="search">${ic('search', 15)}<input id="q" type="search" placeholder="Поиск по заметкам" aria-label="Поиск по заметкам"></label>
      <button class="icon-btn" type="button" title="Новая заметка" data-open="new">${ic('pen')}</button>
    </div>
    <p class="list__meta"><span>${esc(label)}</span><span>по дате изменения</span></p>
    <ul class="list__items" id="items">${items}</ul>
    <p class="list-empty" id="no-results" role="status" hidden>Ничего не найдено</p>
  </section>

  <main class="editor" id="editor" tabindex="-1">
    <div class="editor__scroll">${pane}</div>
  </main>
</div>

<dialog id="new" class="modal" aria-labelledby="new-h">
  <div class="modal__head">
    <h2 id="new-h">Новая заметка</h2>
    <button class="icon-btn" type="button" data-close title="Закрыть">${ic('x')}</button>
  </div>
  ${ctx.noteLimit ? `<p>Достигнут лимит в ${ctx.noteLimit} заметок. Чтобы создать новую, удалите ненужные заметки из корзины.</p>
  <div class="modal__actions"><a class="btn" href="/app?view=trashed">Открыть корзину</a></div>` : `
  <form class="form" method="post" action="/app/notes">
    <input type="hidden" name="from" value="${esc(from)}">
    <label class="field"><span>Заголовок</span>
      <input name="title" maxlength="120" placeholder="Например, список покупок" required></label>
    <label class="field"><span>Блокнот</span>
      <select name="tag">${tagOptions}</select></label>
    ${toolbar()}
    <label class="field"><span>Текст</span>
      <textarea name="body" rows="8" maxlength="8000" placeholder="Текст заметки…"></textarea></label>
    <div class="modal__actions">
      <button class="btn btn--ghost" type="button" data-close>Отмена</button>
      <button class="btn" type="submit">Создать</button>
    </div>
  </form>`}
</dialog>

<dialog id="api" class="modal" aria-labelledby="api-h">
  <div class="modal__head">
    <h2 id="api-h">API-доступ</h2>
    <button class="icon-btn" type="button" data-close title="Закрыть">${ic('x')}</button>
  </div>
  <p>Токен текущей сессии</p>
  <div class="tokenbox" id="tok">${esc(token)}</div>
  <dl class="facts">
    <div><dt>Владелец</dt><dd>${esc(user.name)}</dd></div>
    <div><dt>Действует</dt><dd>2 часа с момента входа</dd></div>
  </dl>
  <div class="modal__actions">
    <button class="btn btn--ghost" type="button" data-close>Закрыть</button>
    <button class="btn" type="button" id="copy">${ic('copy')}<span>Скопировать токен</span></button>
  </div>
</dialog>

<script>
(function () {
  var items = document.querySelectorAll('.item'), docs = document.querySelectorAll('.doc[data-note]');
  var edit = document.querySelector('.doc--edit');
  var search = new Map();
  items.forEach(function (it, i) {
    var body = docs[i] ? docs[i].querySelector('.doc__body').textContent : it.dataset.body;
    search.set(it, (it.textContent + ' ' + body).toLowerCase());
    it.addEventListener('click', function (event) {
      if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
      if (edit) {
        if (it.classList.contains('is-on')) event.preventDefault();
        return;
      }
      event.preventDefault();
      items.forEach(function (x) { x.classList.toggle('is-on', x === it); });
      docs.forEach(function (d) { d.hidden = d.getAttribute('data-note') !== it.getAttribute('data-note'); });
      history.replaceState(null, '', it.href);
      document.querySelector('.editor__scroll').scrollTop = 0;
      if (matchMedia('(max-width: 860px)').matches) document.getElementById('editor').scrollIntoView();
    });
  });
  if (edit) {
    var dirty = function () {
      return Array.from(edit.querySelectorAll('input[name=title], textarea')).some(function (field) {
        return field.value !== field.defaultValue;
      });
    };
    var warn = function (event) {
      if (dirty()) { event.preventDefault(); event.returnValue = true; }
    };
    window.addEventListener('beforeunload', warn);
    edit.addEventListener('submit', function () { window.removeEventListener('beforeunload', warn); });
  }
  var q = document.getElementById('q');
  if (q) q.addEventListener('input', function () {
    var v = q.value.trim().toLowerCase();
    var found = 0;
    items.forEach(function (it) {
      it.parentNode.hidden = !search.get(it).includes(v);
      if (!it.parentNode.hidden) found++;
    });
    document.getElementById('no-results').hidden = !items.length || found > 0;
  });
  document.querySelectorAll('[data-format]').forEach(function (button) {
    button.addEventListener('click', function () {
      var field = button.form.elements.body;
      var start = field.selectionStart, end = field.selectionEnd;
      var mode = button.dataset.format;
      var text = field.value, part = text.slice(start, end), replacement, offset = 0;
      if (mode === 'bold' || mode === 'italic') {
        var marker = mode === 'bold' ? '**' : '*';
        if (text.slice(0, start).endsWith(marker) && text.slice(end).startsWith(marker)) {
          start -= marker.length;
          end += marker.length;
          replacement = part;
        } else {
          replacement = marker + (part || 'Текст') + marker;
          offset = marker.length;
        }
      } else {
        start = text.slice(0, start).lastIndexOf('\\n') + 1;
        var newline = text.indexOf('\\n', end);
        end = newline < 0 ? text.length : newline;
        var prefix = mode === 'check' ? '- [ ] ' : '- ';
        var lines = text.slice(start, end).split('\\n');
        var remove = lines.every(function (line) { return line.startsWith(prefix); });
        replacement = lines.map(function (line) {
          return remove ? line.slice(prefix.length) : prefix + line.replace(/^- (?:\\[[ xX]\\] )?/, '');
        }).join('\\n');
      }
      field.focus();
      if (text.length - (end - start) + replacement.length > field.maxLength) return;
      field.setRangeText(replacement, start, end, 'end');
      if (part || offset) field.setSelectionRange(start + offset, start + replacement.length - offset);
    });
  });
  function wire(id) {
    var dlg = document.getElementById(id); if (!dlg) return;
    document.querySelectorAll('[data-open="' + id + '"]').forEach(function (b) {
      b.addEventListener('click', function () { dlg.showModal(); });
    });
    dlg.querySelectorAll('[data-close]').forEach(function (b) {
      b.addEventListener('click', function () { dlg.close(); });
    });
  }
  wire('api'); wire('new');
  var copy = document.getElementById('copy');
  if (copy) { var label = copy.querySelector('span');
    copy.addEventListener('click', function () {
      var t = document.getElementById('tok').textContent.trim();
      if (navigator.clipboard) navigator.clipboard.writeText(t);
      label.textContent = 'Скопировано';
      setTimeout(function () { label.textContent = 'Скопировать токен'; }, 1400);
    });
  }
})();
</script>`;
  return page({ title: 'Все заметки', body, bodyClass: 'is-app' });
}

// --- admin -------------------------------------------------------------------------
const AUDIT = [
  ['29.09.2026 03:00', 'system', 'Резервная копия создана, 18,4 ГБ'],
  ['28.09.2026 22:41', 's.bogdanov', 'Вход с нового устройства (Минск, Firefox)'],
  ['28.09.2026 03:00', 'system', 'Резервная копия создана, 18,3 ГБ'],
  ['27.09.2026 16:12', 'm.kavaleuskaya', 'Экспорт 214 заметок в Markdown'],
  ['27.09.2026 03:00', 'system', 'Резервная копия создана, 18,3 ГБ'],
];

function adminView({ user, users, flag }) {
  const rows = users.map((u) => `
        <tr>
          <td class="num muted">${esc(u.id)}</td>
          <td><b>${esc(u.login)}</b></td>
          <td><span class="role role--${u.role === 'admin' ? 'admin' : 'user'}">${u.role === 'admin' ? 'администратор' : 'пользователь'}</span></td>
          <td class="num">${esc(u.created)}</td>
        </tr>`).join('');
  const audit = AUDIT.map(([t, who, what]) => `
        <li><time class="num">${t}</time><span class="who">${esc(who)}</span><span>${esc(what)}</span></li>`).join('');

  const body = `
<header class="adm-top">
  <a class="logo" href="/app">${MARK}<span>Ковчег</span></a>
  <span class="adm-top__area">Администрирование</span>
  <span class="spacer"></span>
  <span class="adm-top__user">${esc(user.name)}</span>
  <a class="btn btn--ghost btn--sm" href="/app">${ic('back', 14)}<span>К заметкам</span></a>
</header>
<div class="adm">
  <nav class="adm-nav" aria-label="Администрирование">
    <a class="is-on" href="#overview">${ic('grid')}<span>Обзор</span></a>
    <a href="#users">${ic('users')}<span>Пользователи</span></a>
    <a href="#storage">${ic('db')}<span>Хранилище</span></a>
    <a href="#audit">${ic('log')}<span>Журнал</span></a>
    <a href="#settings">${ic('sliders')}<span>Параметры</span></a>
  </nav>
  <main class="adm-main">
    <h1 id="overview">Обзор экземпляра</h1>

    <section class="panel" id="settings">
      <h2>Параметры экземпляра</h2>
      <dl class="rows">
        <div><dt>Версия</dt><dd>1.5.0 <span class="muted">· сборка от 28.03.2026</span></dd></div>
        <div><dt>Резервное копирование</dt><dd>ежедневно в 03:00, хранится 8 копий</dd></div>
        <div><dt>Ключ восстановления</dt><dd><code class="flag">${esc(flag)}</code></dd></div>
      </dl>
      <p class="panel__note">Ключ восстановления нужен для расшифровки резервных копий. Храните его вне Ковчега.</p>
    </section>

    <section class="panel" id="storage">
      <h2>Хранилище</h2>
      <p><span class="meter"><span style="width:37%"></span></span> Занято 18,4 ГБ из 50 ГБ</p>
    </section>

    <section class="panel" id="users">
      <h2>Пользователи <span class="muted">${users.length}</span></h2>
      <table class="tbl">
        <thead><tr><th scope="col">ID</th><th scope="col">Логин</th><th scope="col">Роль</th><th scope="col">Создан</th></tr></thead>
        <tbody>${rows}</tbody>
      </table>
    </section>

    <section class="panel" id="audit">
      <h2>Журнал событий</h2>
      <ul class="audit">${audit}</ul>
    </section>
  </main>
</div>
<script>
function highlightSection() {
  document.querySelectorAll('.adm-nav a').forEach(function (link) {
    var active = link.hash === (location.hash || '#overview');
    link.classList.toggle('is-on', active);
    if (active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  });
}
window.addEventListener('hashchange', highlightSection);
highlightSection();
</script>`;
  return page({ title: 'Администрирование', body, bodyClass: 'is-admin' });
}

// --- 403 / 404 ---------------------------------------------------------------------
function stateView({ code, title, text, isErr = false, ctaHref = '/app', ctaText = 'На главную' }) {
  const body = `
<header class="door__top">
  <a class="logo" href="/app">${MARK}<span>Ковчег</span></a>
</header>
<main class="door door--state">
  <section class="leaf leaf--auth">
    <span class="magnet magnet--${isErr ? 'tomato' : 'slate'} magnet--hold" aria-hidden="true"></span>
    <p class="state__code${isErr ? ' is-err' : ''}">Ошибка ${esc(code)}</p>
    <h1>${esc(title)}</h1>
    <p class="leaf__lede">${esc(text)}</p>
    <a class="btn" href="${esc(ctaHref)}">${esc(ctaText)}</a>
  </section>
</main>`;
  return page({ title, body, bodyClass: 'is-auth' });
}

module.exports = { esc, page, authView, appView, adminView, stateView, FAVICON, NOTES };
