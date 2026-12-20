<?php
// Server-rendered views for «Хранилище» — the rare-books OPAC. All dynamic values pass through esc().

function esc($s): string
{
    return htmlspecialchars((string)($s ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

const ASSET_V = '2.5.2';

const FAVICON =
    '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32">'
    . '<rect width="32" height="32" rx="4" fill="#24364f"/>'
    . '<rect x="9" y="7" width="14" height="19" fill="#f6f5f2"/>'
    . '<path d="M12 12h8M12 15.5h8M12 19h5" stroke="#24364f" stroke-width="1.4"/>'
    . '<path d="M20.5 22.5l3.5 4" stroke="#c4483a" stroke-width="1.8" stroke-linecap="round"/></svg>';

function page(string $title, string $body, string $bodyClass = ''): string
{
    $cls = $bodyClass ? ' class="' . esc($bodyClass) . '"' : '';
    return "<!doctype html>\n<html lang=\"ru\">\n<head>\n"
        . "<meta charset=\"utf-8\">\n"
        . "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        . "<title>" . esc($title) . " — Электронный каталог отдела редких книг</title>\n"
        . "<link rel=\"icon\" href=\"/favicon.svg\" type=\"image/svg+xml\">\n"
        . "<link rel=\"preload\" href=\"/assets/fonts/pt-serif-cyrillic-400-normal.woff2\" as=\"font\" type=\"font/woff2\" crossorigin>\n"
        . "<link rel=\"stylesheet\" href=\"/assets/style.css?v=" . ASSET_V . "\">\n"
        . "</head>\n<body{$cls}>\n{$body}\n</body>\n</html>";
}

function header_bar(string $active = 'search'): string
{
    $on = fn($k) => $active === $k ? ' class="on" aria-current="page"' : '';
    return '
<header class="head">
  <div class="head__in">
    <a class="head__brand" href="/">
      <svg class="head__mark" viewBox="0 0 32 32" aria-hidden="true"><rect x="7" y="6" width="15" height="20" class="head__sheet"/><path d="M10 11.5h9M10 15h9M10 18.5h6" class="head__lines"/><path d="M21 22l4 4.5" class="head__pencil"/></svg>
      <span><b>Электронный каталог</b><small>Научная библиотека · отдел редких книг и рукописей</small></span>
    </a>
    <p class="head__hours">Читальный зал открыт<br>пн–пт 9:00–17:00</p>
  </div>
</header>
<nav class="menu" aria-label="Разделы каталога">
  <div class="menu__in">
    <a href="/"' . $on('search') . '>Поиск</a>
    <a href="/collections"' . $on('collections') . '>Мои подборки</a>
    <span class="menu__txt">Помощь: доб. 214</span>
  </div>
</nav>';
}

function footer_bar(): string
{
    return '
<footer class="foot">
  <div class="foot__in">
    <span>Отдел редких книг и рукописей · читальный зал, ауд. 214 · пн–пт 9:00–17:00, санитарный день — последняя пятница месяца</span>
    <span>АИБС «Хранилище» 2.5 · © 2026</span>
  </div>
</footer>';
}

function sidePanel(string $order): string
{
    return '
<aside class="side">
  <section class="box">
    <h2>База данных</h2>
    <p class="box__sel">Редкие книги (РК)</p>
  </section>
  <section class="box">
    <h2>Заявка читателя № 214</h2>
    <p>Иван Фёдоров. «Апостол», 1574. Прошу выдать в читальный зал.</p>
    <form method="get"><input type="hidden" name="q" value="Апостол"><label>Шифр хранения <input name="order" value="' . esc($order) . '" required></label> <button>Сверить заказ</button></form>
    <h2>Выдача изданий</h2>
    <p>Издания фонда выдаются только в читальном зале отдела по читательскому билету. Копирование — по заявке, после осмотра реставратором.</p>
  </section>
</aside>';
}

// Condition note shown on every record. Cosmetic: derived from the record number so it is
// stable between searches; the database stores no condition field.
function conditionNote($id): array
{
    $notes = [
        ['хорошая', 'переплёт целый, блок без утрат', ''],
        ['удовлетворительная', 'потёртости переплёта, фоксинг на первых листах', ''],
        ['удовлетворительная', 'реставрирован в 2019 г., корешок заменён', ''],
        ['требует реставрации', 'надрывы по сгибам, выдача только в копии', 'is-red'],
    ];
    return $notes[crc32((string)$id) % count($notes)];
}

// One OPAC record per row. Every selected column is shown under its own label.
function resultsTable(array $rows): string
{
    if (!$rows) {
        return '<p class="empty">По вашему запросу ничего не найдено. Проверьте написание или сократите запрос до одного слова.</p>';
    }
    $out = '<ol class="recs">';
    $n = 0;
    foreach ($rows as $r) {
        $n++;
        [$cond, $condNote, $condCls] = conditionNote($r['id']);
        $out .= '<li class="rec">'
            . '<div class="rec__shoulder">'
            . '<span class="rec__n">' . $n . '</span>'
            . '<span class="tagl"><span class="tagl__hole" aria-hidden="true"></span><span class="tagl__lbl">Шифр хранения</span><span class="tagl__v">' . esc($r['shelf']) . '</span></span>'
            . '</div>'
            . '<div class="rec__body">'
            . '<p class="rec__title">' . esc($r['title']) . '</p>'
            . '<dl class="rec__f">'
            . '<div><dt>Автор</dt><dd>' . esc($r['author']) . '</dd></div>'
            . '<div><dt>Год издания</dt><dd>' . esc($r['year']) . '</dd></div>'
            . '<div><dt>№ записи</dt><dd class="mono">' . esc($r['id']) . '</dd></div>'
            . '</dl>'
            . '<p class="rec__cond ' . $condCls . '">Сохранность: ' . esc($cond) . ' — ' . esc($condNote) . '</p>'
            . '<p class="rec__ex">Экземпляры: 1 — читальный зал отдела</p>'
            . '</div></li>';
    }
    return $out . '</ol>';
}

function searchPage(string $q, array $rows, ?string $error, bool $searched): string
{
    $notice = '';
    if ($error === null && isset($_GET['order'])) {
        $match = array_filter($rows, static fn($r) => $r['title'] === 'Апостол' && (int)$r['year'] === 1574 && $r['shelf'] === $_GET['order']);
        $notice .= '<p role="status">' . ($match ? 'Заказ подтверждён по каталогу.' : 'Экземпляр не соответствует заявке.') . '</p>';
    }
    $results = '';
    if ($error !== null) {
        $results = '<p class="dberr" role="alert">Не удалось выполнить поиск. Измените запрос или повторите поиск позже.</p>';
    } elseif ($searched) {
        $results = '
    <div class="resbar">
      <span>Найдено документов: <b>' . count($rows) . '</b></span>
      <span class="resbar__sort">Сортировка: по году издания</span>
    </div>' . $notice . resultsTable($rows);
    } else {
        $results = '
    <div class="intro">
      <p>В электронном каталоге описана часть фонда отдела: старопечатные книги, издания XVIII–XIX веков
        и рукописные летописные списки. Всего в фонде отдела около 40 000 единиц хранения.</p>
      <p>Поиск ведётся по заглавию издания. Введите слово или часть заглавия, например <i>грамматика</i>
        или <i>летопись</i>.</p>
      <p class="intro__note"><b>Пометка реставратора.</b> Каждое издание осматривается перед выдачей: в записи указана сохранность экземпляра.
        Издания с пометкой «требует реставрации» выдаются только в копии.</p>
    </div>';
    }

    $body = header_bar('search') . '
<div class="wrap">
  ' . sidePanel(is_string($_GET['order'] ?? null) ? $_GET['order'] : '') . '
  <main class="main">
    <h1>Простой поиск</h1>
    <form class="search" method="get" action="/">
      <label for="q">Заглавие</label>
      <input id="q" type="text" name="q" value="' . esc($q) . '" autocomplete="off" spellcheck="false">
      <button type="submit">Найти</button>
    </form>
    ' . ($searched ? '<form class="search" method="post" action="/collections/save"><label for="collection-title">Сохранить как подборку</label><input id="collection-title" name="title" required maxlength="160" placeholder="Название подборки"><input type="hidden" name="criterion" value="' . esc($q) . '"><button type="submit">Сохранить</button></form>' : '') . '
    ' . $results . '
  </main>
</div>' . footer_bar();

    return page($searched ? 'Результаты поиска' : 'Поиск', $body);
}

function collectionsPage(array $items, ?string $error = null): string
{
    $body = header_bar('collections') . '<div class="wrap wrap--single"><main class="main"><h1>Мои подборки</h1><p>Сохранённые критерии можно повторно открыть и распечатать как каталожный лист.</p>'
        . ($error ? '<p class="dberr" role="alert">' . esc($error) . '</p>' : '');
    if (!$items) {
        $body .= '<p class="empty">Подборок пока нет. Выполните поиск и сохраните его критерий под понятным названием.</p>';
    } else {
        $body .= '<ol class="recs">';
        foreach ($items as $item) {
            $body .= '<li class="rec"><div class="rec__body"><p class="rec__title">' . esc($item['title']) . '</p><dl class="rec__f"><div><dt>Критерий отбора</dt><dd>' . esc($item['criterion']) . '</dd></div><div><dt>№ подборки</dt><dd>' . (int)$item['id'] . '</dd></div></dl><p><a href="/collections/print?id=' . (int)$item['id'] . '">Печатный лист</a></p><form method="post" action="/collections/delete"><input type="hidden" name="id" value="' . (int)$item['id'] . '"><button type="submit">Удалить</button></form></div></li>';
        }
        $body .= '</ol>';
    }
    $body .= '</main></div>' . footer_bar();
    return page('Мои подборки', $body);
}

function printPage(array $collection, array $rows, ?string $error): string
{
    $body = '<main class="main print-sheet"><h1>Каталожный лист</h1><p>Подборка: <b>' . esc($collection['title']) . '</b> · № ' . (int)$collection['id'] . '</p><p>Критерий отбора: ' . esc($collection['criterion']) . '</p><p>Изданий в листе: ' . count($rows) . '</p>';
    $body .= $error ? '<p class="dberr">' . esc($error) . '</p>' : resultsTable($rows);
    $body .= '<p><a href="/collections">Вернуться к подборкам</a></p></main>';
    return page('Печатный лист — ' . $collection['title'], $body);
}

function notFoundPage(): string
{
    $body = header_bar('') . '
<div class="wrap wrap--single">
  <main class="main state">
    <h1>Страница не найдена</h1>
    <p>Такого раздела в электронном каталоге нет. Возможно, ссылка устарела после обновления каталога.</p>
    <p><a href="/">Перейти к поиску</a></p>
  </main>
</div>' . footer_bar();
    return page('Страница не найдена', $body);
}
