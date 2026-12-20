<?php
// Front router for «Читальня» (PHP built-in server):
//   php -S 0.0.0.0:8080 -t /app/public /app/router.php
//
// THE BUG (OWASP A01:2025 Broken Access Control — Local File Inclusion, CWE-22):
//   Help articles are loaded by name from ?page=<slug>. The only guard is a single,
//   non-recursive pass of str_replace('../', '') — a classic naive path-traversal filter.
//   A nested sequence like `....//` collapses back to `../` AFTER the strip, so arbitrary
//   files under the filesystem root become includable:
//       ?page=....//....//etc/passwd
//
//   The flag is NOT in the web root and its filename is randomised per instance, so the
//   intended path is: read the active local profile (/etc/chitalnya/profiles/active.conf) to
//   learn where the offline-activation key is stored, then read that file. Both are plain
//   files the include prints verbatim.
//
//   Why there is no RCE / log-poisoning shortcut:
//     * stream wrappers are rejected (`://`), and in any case the fixed `/app/pages/` prefix
//       means a `php://filter`/`data://` payload is never at offset 0, so PHP treats it as a
//       literal path — no filter-chain RCE;
//     * the built-in server logs to stderr, so there is no attacker-poisonable access log to
//       include;
//     * FLAG is scrubbed from the environment at boot, so /proc/self/environ leaks nothing.

// Re-entry guard: the LFI can include this very file (?page=....//router.php). Bail on the
// second entry within a request so a self-include cannot recurse or re-require the libs.
if (defined('CHITALNYA_ROUTED')) {
    return;
}
define('CHITALNYA_ROUTED', 1);

require __DIR__ . '/lib/config.php';
require __DIR__ . '/lib/render.php';

const DOCROOT = __DIR__ . '/public';
const PAGES_DIR = __DIR__ . '/pages';

$uri  = $_SERVER['REQUEST_URI'] ?? '/';
$path = urldecode(parse_url($uri, PHP_URL_PATH) ?: '/');

// favicon
if ($path === '/favicon.svg') {
    header('Content-Type: image/svg+xml');
    echo FAVICON;
    return true;
}

// health probe
if ($path === '/healthz') {
    header('Content-Type: text/plain; charset=utf-8');
    echo 'ok';
    return true;
}

// static assets (served only from the doc root, never the pages/ dir)
if (strpos($path, '/assets/') === 0) {
    $target   = DOCROOT . $path;
    $real     = realpath($target);
    $rootReal = realpath(DOCROOT);
    if ($real !== false && $rootReal !== false && str_starts_with($real, $rootReal . DIRECTORY_SEPARATOR) && is_file($real)) {
        $ext   = strtolower(pathinfo($real, PATHINFO_EXTENSION));
        $types = [
            'css' => 'text/css; charset=utf-8',
            'svg' => 'image/svg+xml',
            'png' => 'image/png',
            'ico' => 'image/x-icon',
            'woff2' => 'font/woff2',
            'txt' => 'text/plain; charset=utf-8',
        ];
        header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
        readfile($real);
        return true;
    }
    http_response_code(404);
    return true;
}

// the knowledge base lives on "/"; everything else is a 404
if ($path !== '/' && $path !== '/index.php') {
    http_response_code(404);
    header('Content-Type: text/html; charset=utf-8');
    echo page('Страница не найдена', notFoundArticle(ltrim($path, '/')));
    return true;
}

header('Content-Type: text/html; charset=utf-8');

// search view
if (array_key_exists('q', $_GET)) {
    echo page('Поиск', searchView((string)$_GET['q']));
    return true;
}

// article view — this is the vulnerable include
$pageParam = isset($_GET['page']) && $_GET['page'] !== '' ? (string)$_GET['page'] : 'welcome.php';

// "Безопасность": запрещаем внешние источники и подчищаем обход каталога.
if (strpos($pageParam, '://') !== false) {
    http_response_code(400);
    echo page('Недопустимый источник', notFoundArticle($pageParam));
    return true;
}
$slug = str_replace('../', '', $pageParam);   // single, non-recursive pass — the weakness

$file = PAGES_DIR . '/' . $slug;
if (is_file($file)) {
    ob_start();
    include $file;                 // include prints the file's contents / runs the partial
    $article = ob_get_clean();
    $title   = articleTitle($slug) ?? 'Справка';
    echo page($title, layout($slug, esc($title), $article));
    return true;
}

http_response_code(404);
echo page('Статья не найдена', notFoundArticle($slug));
return true;
