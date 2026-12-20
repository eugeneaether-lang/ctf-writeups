<?php
// Server-rendered views for «Галерейка» — a lightweight photo host. Dynamic values go through esc().

const ASSET_V = '2.1.1';

function esc($s): string
{
    return htmlspecialchars((string)($s ?? ''), ENT_QUOTES | ENT_SUBSTITUTE, 'UTF-8');
}

function page(string $title, string $body): string
{
    return "<!doctype html>\n<html lang=\"ru\">\n<head>\n"
        . "<meta charset=\"utf-8\">\n"
        . "<meta name=\"viewport\" content=\"width=device-width, initial-scale=1\">\n"
        . "<title>" . esc($title) . " — Галерейка</title>\n"
        . "<meta name=\"description\" content=\"Галерейка — простой фотохостинг: загрузите изображение и поделитесь ссылкой.\">\n"
        . "<link rel=\"icon\" href=\"/assets/favicon.svg\" type=\"image/svg+xml\">\n"
        . "<link rel=\"preload\" href=\"/assets/fonts/wix-madefor-text-cyrillic-wght-normal.woff2\" as=\"font\" type=\"font/woff2\" crossorigin>\n"
        . "<link rel=\"stylesheet\" href=\"/assets/style.css?v=" . ASSET_V . "\">\n"
        . "</head>\n<body>\n{$body}\n</body>\n</html>";
}

function header_bar(bool $contact = false): string
{
    return '
<header class="top">
  <div class="top__in">
    <a class="brand" href="/">
      <svg class="brand__mark" viewBox="0 0 32 32" aria-hidden="true"><rect x="4" y="4" width="24" height="24" class="brand__frame"/><rect x="8" y="8" width="16" height="16" class="brand__mat"/><path d="M10 22l4.5-5 3 3 2.5-2.5L22 22z" class="brand__pic"/><circle cx="13" cy="12.5" r="1.8" class="brand__pic"/></svg>
      <span>Галерейка</span>
    </a>
    <nav class="top__nav" aria-label="Разделы">
      <a href="/"' . ($contact ? '' : ' aria-current="page"') . '>Загрузка и лента</a>
      <a href="/contact.php"' . ($contact ? ' aria-current="page"' : '') . '>Контактный лист</a>
    </nav>
  </div>
</header>';
}

function footer_bar(): string
{
    return '
<footer class="foot">
  <div class="foot__in">
    <span>Галерейка — хостинг изображений. Загружая файл, вы подтверждаете права на него.</span>
    <span>© 2024–2026 · beta</span>
  </div>
</footer>';
}

function flashBox(?array $flash): string
{
    if (!$flash) return '';
    [$kind, $msg, $link, $preview] = array_pad($flash, 4, null);
    if ($kind === 'ok' && $link) {
        $l = esc($link);
        return '
<section class="links" aria-labelledby="links-h">
  <p class="links__status" id="links-h">' . esc($msg) . ' <a href="' . $l . '">' . $l . '</a></p>
  ' . ($preview ? '<form method="post" action="/preview.php"><input type="hidden" name="id" value="' . esc($preview) . '"><button type="submit">Подготовить превью</button></form>' : '') . '
  <div class="links__rows">
    <label class="links__row"><span>Прямая ссылка</span><input readonly data-kind="url" value="' . $l . '"><button type="button" data-copy>Копировать</button></label>
    <label class="links__row"><span>Для форума (BB-код)</span><input readonly data-kind="bb" value="[img]' . $l . '[/img]"><button type="button" data-copy>Копировать</button></label>
    <label class="links__row"><span>Для сайта (HTML)</span><input readonly data-kind="html" value="&lt;img src=&quot;' . $l . '&quot; alt=&quot;&quot;&gt;"><button type="button" data-copy>Копировать</button></label>
  </div>
</section>
<script>
(function () {
  var o = location.origin;
  document.querySelectorAll(".links__row input").forEach(function (i) {
    i.value = i.value.split("/uploads/").join(o + "/uploads/");
  });
  document.querySelectorAll("[data-copy]").forEach(function (b) {
    b.addEventListener("click", function () {
      var i = b.parentNode.querySelector("input");
      i.select();
      if (navigator.clipboard) navigator.clipboard.writeText(i.value);
      b.textContent = "Скопировано";
      setTimeout(function () { b.textContent = "Копировать"; }, 1400);
    });
  });
})();
</script>';
    }
    $cls = $kind === 'ok' ? 'flash flash--ok' : 'flash flash--err';
    return '<div class="' . $cls . '" role="alert">' . esc($msg) . '</div>';
}

function uploadForm(): string
{
    return '
<form class="uploader" method="post" action="/" enctype="multipart/form-data">
  <div class="uploader__drop">
    <input id="photo" type="file" name="photo" accept="image/*" required>
    <label for="photo" class="uploader__label"><b>Выберите изображение</b> или перетащите его сюда</label>
    <p class="uploader__hint">JPEG, PNG, GIF или WebP, до 2 МБ.</p>
  </div>
  <button type="submit">Загрузить</button>
</form>';
}

const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp', 'bmp', 'avif'];

function galleryGrid(array $items): string
{
    if (!$items) return '<p class="board__empty">Пока пусто. Загрузите первое изображение — оно появится на доске после приёма.</p>';
    $cards = '';
    foreach ($items as $it) {
        $original = '/uploads/' . rawurlencode($it['original']);
        $preview = $it['preview'] ? '/uploads/' . rawurlencode($it['preview']) : null;
        $cards .= '<figure class="card"><a class="card__mat" href="' . esc($original) . '"><img src="' . esc($original) . '" alt="' . esc($it['originalName']) . '"></a><figcaption class="plate"><span class="plate__name">' . esc($it['originalName']) . '</span><span class="plate__sub">Принято · опубликовано · ' . (int)$it['width'] . '×' . (int)$it['height'] . ' · ' . esc(humanSize($it['size'])) . '</span><a href="' . esc($original) . '">Оригинал</a>';
        if ($preview) $cards .= ' · <a href="' . esc($preview) . '">Превью готово</a>';
        else $cards .= '<form method="post" action="/preview.php"><input type="hidden" name="id" value="' . esc($it['id']) . '"><button type="submit">Подготовить превью</button></form><span class="plate__sub">Превью не подготовлено</span>';
        $cards .= '</figcaption></figure>';
    }
    return '<div class="grid">' . $cards . '</div>';
}

function filesWord(int $n): string
{
    $m10 = $n % 10; $m100 = $n % 100;
    if ($m10 === 1 && $m100 !== 11) return 'файл';
    if ($m10 >= 2 && $m10 <= 4 && ($m100 < 12 || $m100 > 14)) return 'файла';
    return 'файлов';
}

function homePage(?array $flash, array $items): string
{
    $body = header_bar() . '
<main class="wrap">
  <section class="desk" aria-labelledby="up-h">
    <div class="desk__text">
      <h1 id="up-h">Загрузите фото</h1>
      <p class="desk__lead">Получите прямую ссылку и готовый код, чтобы вставить картинку в чат, на форум или на страницу.</p>
    </div>
    ' . uploadForm() . '
  </section>
  ' . flashBox($flash) . '
</main>
<section class="board" aria-labelledby="board-h">
  <div class="board__in">
    <div class="board__head"><h2 id="board-h">Свежие загрузки</h2><span>' . count($items) . ' ' . filesWord(count($items)) . ' на доске</span></div>
    ' . galleryGrid($items) . '
  </div>
</section>' . footer_bar();
    return page('Загрузка фото', $body);
}
