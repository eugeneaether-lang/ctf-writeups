<?php
require __DIR__ . '/lib/views.php';
require __DIR__ . '/lib/db.php';
require __DIR__ . '/lib/search.php';
const DOCROOT = '/app/public';
$path = urldecode(parse_url($_SERVER['REQUEST_URI'] ?? '/', PHP_URL_PATH) ?: '/');
$method = $_SERVER['REQUEST_METHOD'] ?? 'GET';
if ($path === '/favicon.svg') { header('Content-Type: image/svg+xml'); echo FAVICON; return true; }
if ($path === '/healthz') { header('Content-Type: text/plain; charset=utf-8'); echo 'ok'; return true; }

if (($path === '/' || $path === '/index.php') && $method === 'GET') {
    header('Content-Type: text/html; charset=utf-8');
    $q = isset($_GET['q']) && is_string($_GET['q']) ? $_GET['q'] : '';
    $rows = $q !== '' ? searchBooks($q) : [];
    echo searchPage($q, $rows, null, $q !== '');
    return true;
}
if ($path === '/collections/save' && $method === 'POST') {
    $title = trim((string)($_POST['title'] ?? ''));
    $criterion = (string)($_POST['criterion'] ?? '');
    if ($title === '' || strlen($title) > 640 || $criterion === '' || strlen($criterion) > 8000) {
        http_response_code(422);
        echo collectionsPage(collections(), 'Укажите название до 160 символов и критерий поиска.');
    } else {
        saveCollection($title, $criterion);
        header('Location: /collections', true, 303);
    }
    return true;
}
if ($path === '/collections' && $method === 'GET') {
    header('Content-Type: text/html; charset=utf-8');
    echo collectionsPage(collections());
    return true;
}
if ($path === '/collections/delete' && $method === 'POST') {
    deleteCollection(filter_var($_POST['id'] ?? 0, FILTER_VALIDATE_INT) ?: 0);
    header('Location: /collections', true, 303);
    return true;
}
if ($path === '/collections/print' && $method === 'GET') {
    header('Content-Type: text/html; charset=utf-8');
    header('Cache-Control: no-store');
    $collection = findCollection(filter_var($_GET['id'] ?? 0, FILTER_VALIDATE_INT) ?: 0);
    if (!$collection) { http_response_code(404); echo notFoundPage(); return true; }
    [$rows, , $error] = runSearch($collection['criterion']);
    echo printPage($collection, $rows, $error);
    return true;
}

$target = DOCROOT . $path;
$real = realpath($target);
$rootReal = realpath(DOCROOT);
if ($real !== false && $rootReal !== false && strpos($real, $rootReal) === 0 && is_file($real)) {
    $types = ['css' => 'text/css; charset=utf-8', 'svg' => 'image/svg+xml', 'txt' => 'text/plain; charset=utf-8', 'png' => 'image/png', 'ico' => 'image/x-icon', 'woff2' => 'font/woff2'];
    $ext = strtolower(pathinfo($real, PATHINFO_EXTENSION));
    header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
    readfile($real);
    return true;
}
http_response_code(404);
header('Content-Type: text/html; charset=utf-8');
echo notFoundPage();
return true;
