<?php
// Front router for the PHP built-in server.
//   php -S 0.0.0.0:8080 -t /app/public /app/router.php
// Serves the static landing, the (mis)exposed .git directory as raw bytes, and the hidden /panel.
// PHP files under the docroot are streamed as source (never executed) — they are just leaked repo
// artifacts, and none of them contains the flag.

require __DIR__ . '/lib/view.php';

const DOCROOT = '/app/public';

$uri  = $_SERVER['REQUEST_URI'] ?? '/';
$path = urldecode(parse_url($uri, PHP_URL_PATH) ?: '/');

// --- dynamic routes ---
if ($path === '/' || $path === '/index.html') {
    header('Content-Type: text/html; charset=utf-8');
    readfile(DOCROOT . '/index.html');
    return true;
}
if ($path === '/panel' || $path === '/panel/') {
    require __DIR__ . '/lib/panel.php';
    return true;
}
// decoy advertised in robots.txt — a dead end
if (rtrim($path, '/') === '/admin-old') {
    echo page_404();
    return true;
}

// --- static passthrough (assets, robots.txt, and the leaked .git/*) ---
$target = DOCROOT . $path;
$real   = realpath($target);
$rootReal = realpath(DOCROOT);
if ($real !== false && $rootReal !== false && strpos($real, $rootReal) === 0 && is_file($real)) {
    $ext = strtolower(pathinfo($real, PATHINFO_EXTENSION));
    $types = [
        'css'  => 'text/css; charset=utf-8',
        'svg'  => 'image/svg+xml',
        'html' => 'text/html; charset=utf-8',
        'txt'  => 'text/plain; charset=utf-8',
        'js'   => 'application/javascript; charset=utf-8',
        'json' => 'application/json',
        'png'  => 'image/png',
        'jpg'  => 'image/jpeg',
        'ico'  => 'image/x-icon',
        'woff2' => 'font/woff2',
        // leaked source is shown, not run
        'php'  => 'text/plain; charset=utf-8',
    ];
    header('Content-Type: ' . ($types[$ext] ?? 'application/octet-stream'));
    readfile($real);
    return true;
}

echo page_404();
return true;
