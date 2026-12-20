<?php
// «Галерейка» front controller (Apache + mod_php). GET renders the gallery; POST handles an
// upload, validates it (see /var/www/lib/upload.php), and re-renders with a flash message.
require '/var/www/lib/upload.php';
require '/var/www/lib/view.php';

$flash = null;

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    if (!isset($_FILES['photo'])) {
        $flash = ['err', 'Файл не выбран.'];
    } else {
        [$ok, $result] = validateUpload($_FILES['photo']);
        if ($ok) {
            $items = loadRegistry();
            $flash = ['ok', 'Файл принят и опубликован. Превью можно подготовить отдельно.', '/uploads/' . $items[$result]['original'], $result];
        } else {
            $flash = ['err', $result];
        }
    }
}

header('Content-Type: text/html; charset=utf-8');
echo homePage($flash, listUploads());
