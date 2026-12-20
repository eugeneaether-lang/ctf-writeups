'use strict';
// Views for «Обращеніе» — a support forum. esc() guards every dynamic value EXCEPT a ticket's
// body, which is intentionally rendered raw (the stored-XSS sink). Comments and titles are escaped.

function esc(s) {
  return String(s == null ? '' : s)
    .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
}

const FAVICON =
  '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">' +
  '<rect width="32" height="32" rx="6" fill="#2d4a7c"/>' +
  '<path d="M8 9h16a2 2 0 0 1 2 2v8a2 2 0 0 1-2 2H14l-5 4v-4H8a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2z" fill="#eaf0fa"/>' +
  '<path d="M10 13h12M10 16.5h8" stroke="#2d4a7c" stroke-width="1.8" stroke-linecap="round"/></svg>';

function layout(title, body) {
  return '<!doctype html>\n<html lang="ru">\n<head>\n' +
    '<meta charset="utf-8">\n' +
    '<meta name="viewport" content="width=device-width, initial-scale=1">\n' +
    '<title>' + esc(title) + ' — Обращеніе</title>\n' +
    '<meta name="description" content="Обращеніе — форум технической поддержки: обращения, жалобы, ответы модераторов.">\n' +
    '<link rel="icon" href="/favicon.svg" type="image/svg+xml">\n' +
    '<link rel="stylesheet" href="/public/app.css">\n' +
    '</head>\n<body>\n' + header() + '<main class="wrap">' + body + '</main>' + footer() + '\n</body>\n</html>';
}

function header() {
  return '<header class="top"><div class="top__in">' +
    '<a class="brand" href="/"><svg class="brand__m" viewBox="0 0 32 32" aria-hidden="true"><path d="M6 8h20a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2H14l-6 4v-4a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" fill="#2d4a7c"/></svg>' +
    '<span><b>Обращеніе</b><small>форум технической поддержки</small></span></a>' +
    '<span class="top__tag">рабочие часы поддержки: пн–пт 9:00–18:00</span>' +
    '</div></header>';
}

function footer() {
  return '<footer class="foot"><div class="foot__in"><span>Обращеніе</span><span>© 2024–2026</span></div></footer>';
}

function home(mine, isMod) {
  const rows = mine.length
    ? '<ul class="tix">' + mine.map((t) =>
        '<li><a href="/ticket/' + esc(t.id) + '">' + esc(t.title) + '</a>' +
        '<span class="tix__id">#' + esc(t.id) + '</span>' +
        (t.reported ? '<span class="tix__rep">доставлено модератору</span>' : '') + '</li>').join('') +
      '</ul>'
    : '<p class="empty">У вас пока нет обращений.</p>';
  return layout('Мои обращения',
'<section class="hero"><h1>Поддержка «Обращеніе»</h1></section>' +
(isMod ? '<p class="modbar">Вы вошли как <b>модератор</b>. <a href="/panel">Служебная панель</a></p>' : '') +
'<section class="make"><h2>Новое обращение</h2>' +
  '<form method="post" action="/tickets">' +
    '<label for="title">Тема</label>' +
    '<input id="title" name="title" maxlength="200" placeholder="Коротко о проблеме" required>' +
    '<label for="body">Описание</label>' +
    '<textarea id="body" name="body" rows="6" placeholder="Подробности, шаги воспроизведения, ссылки…" required></textarea>' +
    '<button type="submit">Создать обращение</button>' +
  '</form>' +
'</section>' +
'<section class="list"><h2>Мои обращения</h2>' + rows + '</section>');
}

function ticket(t, ctx) {
  const comments = t.comments.length
    ? '<ul class="cmts">' + t.comments.map((c) =>
        '<li><div class="cmts__h"><b>' + esc(c.author) + '</b> <time>' +
        esc(new Date(c.ts).toLocaleString('ru-RU')) + '</time></div>' +
        '<div class="cmts__b">' + esc(c.text) + '</div></li>').join('') + '</ul>'
    : '<p class="empty">Ответов пока нет.</p>';

  return layout(t.title,
'<article class="post"><a class="back" href="/">← Мои обращения</a>' +
  '<h1>' + esc(t.title) + '</h1>' +
  '<p class="post__meta">Обращение <span class="mono">#' + esc(t.id) + '</span>' +
    (ctx.moderator ? ' · просматривает <b>модератор</b>' : '') +
    (t.reported ? ' · <span class="post__rep">доставлено модератору</span>' : '') + '</p>' +
  // --- the stored-XSS sink: the body is rendered exactly as submitted ---
  '<div class="post__body">' + t.body + '</div>' +
  (ctx.conclusion ? '<section class="res"><h2>Служебное заключение</h2><p>Редакция ' + esc(ctx.conclusion.revision) + '</p><div class="mono flag">' + esc(ctx.conclusion.code) + '</div></section>' : '<p class="post__meta">Служебное заключение не выпущено.</p>') +
  '<div class="post__actions">' +
    '<form method="post" action="/ticket/' + esc(t.id) + '/report">' +
      '<button type="submit" class="btn-report">Пожаловаться модератору</button>' +
    '</form>' +
  '</div>' +
'</article>' +
'<section class="replies"><h2>Ответы</h2>' + comments +
  '<form class="cmt-form" method="post" action="/ticket/' + esc(t.id) + '/comments">' +
    '<label for="text">Добавить ответ</label>' +
    '<textarea id="text" name="text" rows="3" placeholder="Комментарий к обращению" required></textarea>' +
    '<button type="submit">Ответить</button>' +
  '</form>' +
'</section>');
}

function reported(t, delivered) {
  const title = delivered ? 'Обращение доставлено' : 'Доставка не подтверждена';
  return layout(title, '<section class="res"><h1>' + title + '</h1><p role="status">Обращение #' + esc(t.id) +
    (delivered ? ' передано дежурному модератору.' : ' сохранено. Повторите отправку со страницы обращения.') +
    '</p><a class="back" href="/ticket/' + esc(t.id) + '">Вернуться к обращению</a></section>');
}

function panel() {
  return layout('Служебная панель',
'<section class="panel"><h1>Служебная панель модератора</h1>' +
  '<dl class="panel__kv">' +
    '<dt>Смена</dt><dd>дневная</dd>' +
    '<dt>Внутренний черновик</dt><dd>просмотр обращений и подготовка заметок дежурной смены</dd>' +
    '<dt>Выпуск заключений</dt><dd>выполняет отдельная служба только после делегирования редакции</dd>' +
  '</dl>' +
'</section>');
}

function notFound() {
  return layout('Не найдено',
'<section class="res"><h1>Обращение не найдено</h1>' +
  '<p>Такого обращения нет, либо оно принадлежит другому пользователю.</p>' +
  '<p><a href="/">← На главную</a></p></section>');
}

function forbidden() {
  return layout('Доступ запрещён',
'<section class="res"><h1>Доступ запрещён</h1>' +
  '<p>Служебная панель доступна только модераторам поддержки.</p>' +
  '<p><a href="/">← На главную</a></p></section>');
}

module.exports = { esc, FAVICON, home, ticket, reported, panel, notFound, forbidden };
