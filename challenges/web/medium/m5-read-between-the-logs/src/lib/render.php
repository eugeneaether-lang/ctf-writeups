<?php
// Server-rendered chrome for «Читальня» — a self-hosted knowledge base / help center.
// All dynamic values pass through esc(). The article bodies live in /app/pages and are
// pulled in by the router (that inclusion is the challenge — see router.php).

function esc($s): string
{
    return htmlspecialchars((string)($s ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

// Knowledge-base table of contents. Drives both the sidebar and the search corpus.
// slug is the file under /app/pages that the viewer loads via ?page=<slug>.
const SECTIONS = [
    'О сервисе' => [
        ['slug' => 'welcome.php',         'title' => 'Что такое «Читальня»'],
        ['slug' => 'about.php',           'title' => 'О системе'],
    ],
    'Начало работы' => [
        ['slug' => 'getting-started.php',  'title' => 'Первые шаги'],
        ['slug' => 'search-tips.php',      'title' => 'Как искать по базе'],
    ],
    'Частые вопросы' => [
        ['slug' => 'faq.php',              'title' => 'Частые вопросы'],
        ['slug' => 'access.php',           'title' => 'Доступ и роли'],
    ],
    'Для администраторов' => [
        ['slug' => 'admin-install.php',    'title' => 'Установка и настройка экземпляра'],
        ['slug' => 'changelog.php',        'title' => 'История версий'],
    ],
    'Поддержка' => [
        ['slug' => 'contacts.php',         'title' => 'Как связаться с нами'],
    ],
];

// Flat lookup: slug => title.
function articleTitle(string $slug): ?string
{
    foreach (SECTIONS as $items) {
        foreach ($items as $a) {
            if ($a['slug'] === $slug) {
                return $a['title'];
            }
        }
    }
    return null;
}

const FAVICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    . '<rect width="32" height="32" rx="5" fill="#f7f6f2"/>'
    . '<rect x="4" y="5" width="24" height="9" fill="#d8402a"/>'
    . '<rect x="4" y="16" width="11" height="11" fill="#2f4fb0"/>'
    . '<rect x="17" y="16" width="11" height="4" fill="#232323"/>'
    . '<rect x="17" y="22" width="11" height="2" fill="#232323"/>'
    . '<rect x="17" y="25" width="7" height="2" fill="#232323"/></svg>';

const ASSET_V = '1.8.1';

// Gouache rubric colour of each contents section (wall-newspaper headings).
const RUBRIC = [
    'О сервисе'            => 'vermilion',
    'Начало работы'        => 'ultramarine',
    'Частые вопросы'       => 'ochre',
    'Для администраторов'  => 'emerald',
    'Поддержка'            => 'graphite',
];

function sectionOf(string $slug): ?string
{
    foreach (SECTIONS as $section => $items) {
        foreach ($items as $a) {
            if ($a['slug'] === $slug) {
                return $section;
            }
        }
    }
    return null;
}

function page(string $title, string $body): string
{
    $cfg = siteConfig();
    $brand = $cfg['title'];
    return "<!doctype html>\n<html lang=\"ru\">\n<head>\n"
        . "<meta charset=\"utf-8\">\n"
        . "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        . "<title>" . esc($title) . " — " . esc($brand) . "</title>\n"
        . "<meta name=\"description\" content=\"База знаний «" . esc($brand) . "» — справка, инструкции и ответы на частые вопросы.\">\n"
        . "<link rel=\"icon\" href=\"/favicon.svg\" type=\"image/svg+xml\">\n"
        . "<link rel=\"preload\" href=\"/assets/fonts/literata-cyrillic-wght-normal.woff2\" as=\"font\" type=\"font/woff2\" crossorigin>\n"
        . "<link rel=\"stylesheet\" href=\"/assets/style.css?v=" . ASSET_V . "\">\n"
        . "</head>\n<body>\n{$body}\n</body>\n</html>";
}

function header_bar(string $q = ''): string
{
    $cfg = siteConfig();
    return '
<header class="masthead">
  <div class="masthead__in">
    <a class="brand" href="/">
      <span class="brand__title">' . esc($cfg['title']) . '</span>
      <span class="brand__issue">База знаний и справочный центр · выпуск 1.6</span>
    </a>
    <form class="finder" method="get" action="/" role="search">
      <input type="search" name="q" value="' . esc($q) . '" placeholder="Поиск по заголовкам статей"
             aria-label="Поиск по базе знаний" autocomplete="off" spellcheck="false">
      <button type="submit">Найти</button>
    </form>
  </div>
  <div class="masthead__rubrics" aria-hidden="true">
    <span class="r r--vermilion"></span><span class="r r--ultramarine"></span><span class="r r--ochre"></span><span class="r r--emerald"></span><span class="r r--graphite"></span>
  </div>
</header>';
}

function sidebar(string $activeSlug = ''): string
{
    $out = '<nav class="toc" aria-label="Разделы базы знаний">';
    foreach (SECTIONS as $section => $items) {
        $tone = RUBRIC[$section] ?? 'graphite';
        $out .= '<div class="toc__group toc__group--' . $tone . '"><h2 class="toc__title rub rub--' . $tone . '">' . esc($section) . '</h2><ul>';
        foreach ($items as $a) {
            $on = $a['slug'] === $activeSlug ? ' class="on" aria-current="page"' : '';
            $out .= '<li><a href="/?page=' . esc(rawurlencode($a['slug'])) . '"' . $on . '>'
                  . esc($a['title']) . '</a></li>';
        }
        $out .= '</ul></div>';
    }
    $out .= '</nav>';
    return $out;
}

function footer_bar(): string
{
    $cfg = siteConfig();
    return '
<footer class="foot">
  <div class="foot__in">
    <span>«' . esc($cfg['title']) . '» — внутренняя база знаний. Поддержка: доб. ' . esc($cfg['support_ext']) . '</span>
    <span>Движок Chitalnya KB 1.6 · © 2024–2026 · редакция базы знаний</span>
  </div>
</footer>';
}

// Previous / next article in contents order (known slugs only).
function neighbours(string $slug): array
{
    $flat = [];
    foreach (SECTIONS as $items) {
        foreach ($items as $a) {
            $flat[] = $a;
        }
    }
    foreach ($flat as $i => $a) {
        if ($a['slug'] === $slug) {
            return [$flat[$i - 1] ?? null, $flat[$i + 1] ?? null];
        }
    }
    return [null, null];
}

// Wrap an article body (already-rendered HTML) in the two-column layout.
function layout(string $activeSlug, string $breadcrumb, string $article, string $q = ''): string
{
    $section = sectionOf($activeSlug);
    $crumbSection = $section !== null
        ? ' / <span class="rub rub--' . (RUBRIC[$section] ?? 'graphite') . ' crumbs__sec">' . esc($section) . '</span>'
        : '';
    [$prev, $next] = neighbours($activeSlug);
    $pager = '';
    if ($prev || $next) {
        $pager = '<nav class="pager" aria-label="Соседние статьи">'
            . ($prev ? '<a class="pager__prev" href="/?page=' . esc(rawurlencode($prev['slug'])) . '"><small>Предыдущая</small>' . esc($prev['title']) . '</a>' : '<span></span>')
            . ($next ? '<a class="pager__next" href="/?page=' . esc(rawurlencode($next['slug'])) . '"><small>Следующая</small>' . esc($next['title']) . '</a>' : '')
            . '</nav>';
    }
    $body = header_bar($q) . '
<div class="wrap">
  ' . sidebar($activeSlug) . '
  <main class="main">
    <details class="toc-m"><summary>Разделы базы знаний</summary>' . sidebar($activeSlug) . '</details>
    <nav class="crumbs" aria-label="Хлебные крошки"><a href="/">База знаний</a>' . $crumbSection . ' / <span>' . $breadcrumb . '</span></nav>
    <article class="doc">
' . $article . '
    </article>
    ' . $pager . '
    <div class="feedback">Эта статья была полезна? Напишите в поддержку — доб. ' . esc(siteConfig()['support_ext']) . '.</div>
  </main>
</div>' . footer_bar();
    return $body;
}

// Search over article titles (safe: fixed in-code corpus, no file access).
function searchView(string $q): string
{
    $needle = mb_strtolower(trim($q), 'UTF-8');
    $hits = [];
    foreach (SECTIONS as $section => $items) {
        foreach ($items as $a) {
            if ($needle === '' || mb_strpos(mb_strtolower($a['title'], 'UTF-8'), $needle, 0, 'UTF-8') !== false) {
                $hits[] = ['section' => $section] + $a;
            }
        }
    }

    $list = '';
    if (!$hits) {
        $list = '<p class="empty">По запросу <b>' . esc($q) . '</b> ничего не найдено. Попробуйте одно ключевое слово или откройте раздел в меню слева.</p>';
    } else {
        $list = '<ul class="results">';
        foreach ($hits as $a) {
            $list .= '<li><a href="/?page=' . esc(rawurlencode($a['slug'])) . '">' . esc($a['title'])
                   . '</a><span class="results__sec">' . esc($a['section']) . '</span></li>';
        }
        $list .= '</ul>';
    }

    $article = '<h1>Результаты поиска</h1>'
        . '<p class="lead">Запрос: <b>' . esc($q) . '</b> · найдено статей: <b>' . count($hits) . '</b></p>'
        . $list;

    return layout('', 'Поиск', $article, $q);
}

function notFoundArticle(string $slug): string
{
    $article = '<h1>Статья не найдена</h1>'
        . '<p class="lead">Раздел справки <code>' . esc($slug) . '</code> не существует или был перемещён '
        . 'при обновлении базы знаний.</p>'
        . '<p>Выберите статью в меню слева или воспользуйтесь поиском.</p>';
    return layout('', 'Страница не найдена', $article);
}
