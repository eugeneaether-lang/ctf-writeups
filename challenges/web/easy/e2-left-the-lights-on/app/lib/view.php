<?php
// Shared chrome for PHP-rendered pages (/panel, 404) so they match the static landing.

function e($s) { return htmlspecialchars((string)$s, ENT_QUOTES, 'UTF-8'); }

function nav_html() {
  return <<<HTML
<div class="req">
  <div class="wrap req__in">
    <span>г. Минск, ул. Тимирязева, 65Б, оф. 412 · Пн–Пт 9:00–18:00</span>
    <span><a href="tel:+375173361840">+375 (17) 336-18-40</a> · hello@svetoch.by</span>
  </div>
</div>
<header class="top">
  <div class="wrap top__in">
    <a class="logo" href="/"><span class="mark" aria-hidden="true"></span><span class="logo__t">Светоч</span></a>
    <nav class="nav" aria-label="Основное меню">
      <a href="/#how">Как работает</a>
      <a href="/#solutions">Решения</a>
      <a href="/#equipment">Оборудование</a>
      <a href="/#projects">Объекты</a>
      <a href="/#company">О компании</a>
    </nav>
    <a class="btn btn--amber" href="/#contact">Контакты</a>
  </div>
</header>
HTML;
}

function foot_html() {
  return <<<HTML
<footer class="foot">
  <div class="wrap">
    <div class="foot__in">
      <p class="foot__req">ООО «Светоч», УНП 192845317 · 220020, г. Минск, ул. Тимирязева, 65Б, оф. 412</p>
    </div>
    <div class="foot__bottom"><span>© 2022–2026 ООО «Светоч»</span><a href="/panel">Вход для сотрудников</a></div>
  </div>
</footer>
HTML;
}

function layout($title, $body) {
  $nav = nav_html();
  $foot = foot_html();
  $t = e($title);
  return <<<HTML
<!doctype html>
<html lang="ru">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>{$t} — Светоч</title>
<link rel="icon" href="/assets/favicon.svg" type="image/svg+xml">
<link rel="stylesheet" href="/assets/style.css?v=3.1.3">
</head>
<body>
{$nav}
<main>
{$body}
</main>
{$foot}
</body>
</html>
HTML;
}

function page_404() {
  $body = <<<HTML
<div class="state">
  <div>
    <p class="code">Ошибка 404</p>
    <h1>Страница не найдена</h1>
    <p>Возможно, раздел переехал после обновления сайта. Начните с главной или позвоните нам.</p>
    <a class="btn btn--dark" href="/">На главную</a>
  </div>
</div>
HTML;
  http_response_code(404);
  return layout('Страница не найдена', $body);
}
