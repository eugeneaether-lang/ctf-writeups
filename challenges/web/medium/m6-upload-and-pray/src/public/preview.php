<?php
require '/var/www/lib/upload.php';
require '/var/www/lib/view.php';
if ($_SERVER['REQUEST_METHOD'] !== 'POST') { http_response_code(405); exit('Используйте кнопку подготовки превью.'); }
[$ok, $result] = preparePreview((string)($_POST['id'] ?? ''));
header('Content-Type: text/html; charset=utf-8');
if ($ok) echo homePage(['ok', 'Превью подготовлено и опубликовано отдельной ссылкой.', '/uploads/' . $result], listUploads());
else { http_response_code(422); echo homePage(['err', $result], listUploads()); }
