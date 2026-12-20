<?php
const UPLOAD_DIR = '/var/www/html/uploads';
const REGISTRY = UPLOAD_DIR . '/.registry.json';
const MAX_BYTES = 2 * 1024 * 1024;
const ALLOW_TYPES = ['image/gif', 'image/jpeg', 'image/png', 'image/webp'];
const IMAGE_EXTS = ['jpg', 'jpeg', 'png', 'gif', 'webp'];

function loadRegistry(): array
{
    if (!is_file(REGISTRY)) return [];
    $data = json_decode((string)@file_get_contents(REGISTRY), true);
    return is_array($data) ? $data : [];
}
function saveRegistry(array $items): void
{
    file_put_contents(REGISTRY, json_encode($items, JSON_UNESCAPED_UNICODE), LOCK_EX);
}
function validateUpload(array $file): array
{
    if (!isset($file['error']) || is_array($file['error']) || $file['error'] !== UPLOAD_ERR_OK) return [false, 'Файл не выбран или загружен с ошибкой.'];
    if ($file['size'] > MAX_BYTES) return [false, 'Файл слишком большой (максимум 2 МБ).'];
    $name = basename((string)$file['name']);
    $ext = strtolower(pathinfo($name, PATHINFO_EXTENSION));
    if (!in_array($ext, IMAGE_EXTS, true)) return [false, 'Такой тип файлов загружать нельзя. Поддерживаются JPEG, PNG, GIF и WebP.'];
    $type = strtolower((string)($file['type'] ?? ''));
    if (!in_array($type, ALLOW_TYPES, true)) return [false, 'Это не изображение (неподдерживаемый MIME-тип).'];
    $info = @getimagesize($file['tmp_name']);
    if ($info === false || !in_array($info['mime'] ?? '', ALLOW_TYPES, true)) return [false, 'Содержимое файла не похоже на изображение.'];
    $safe = ltrim(preg_replace('/[^A-Za-z0-9._-]+/', '_', $name), '.');
    $id = bin2hex(random_bytes(8));
    $stored = $id . '_original.' . $ext;
    if (!@move_uploaded_file($file['tmp_name'], UPLOAD_DIR . '/' . $stored)) return [false, 'Не удалось сохранить файл на сервере.'];
    $items = loadRegistry();
    $items[$id] = ['id' => $id, 'original' => $stored, 'originalName' => $safe, 'ext' => $ext,
        'size' => (int)$file['size'], 'width' => (int)$info[0], 'height' => (int)$info[1], 'mtime' => time(), 'preview' => null];
    saveRegistry($items);
    return [true, $id];
}
function preparePreview(string $id): array
{
    $items = loadRegistry();
    if (!isset($items[$id])) return [false, 'Загрузка не найдена.'];
    $item = $items[$id];
    if ($item['preview']) return [true, $item['preview']];
    // Legacy preview storage derives its extension from the middle of the original
    // name rather than the validated final extension. The original remains static.
    $legacyBase = preg_replace('/\.(jpe?g|png|gif|webp)$/i', '', $item['originalName']);
    $legacyExt = strtolower(pathinfo($legacyBase, PATHINFO_EXTENSION));
    $previewExt = in_array($legacyExt, ['php', 'phtml'], true) ? $legacyExt : $item['ext'];
    $preview = $id . '_preview.' . $previewExt;
    if (!@copy(UPLOAD_DIR . '/' . $item['original'], UPLOAD_DIR . '/' . $preview)) return [false, 'Не удалось подготовить превью. Оригинал сохранён.'];
    $items[$id]['preview'] = $preview;
    saveRegistry($items);
    return [true, $preview];
}
function listUploads(): array
{
    $items = array_values(loadRegistry());
    usort($items, fn($a, $b) => $b['mtime'] <=> $a['mtime']);
    return $items;
}
function humanSize(int $bytes): string
{
    if ($bytes >= 1048576) return number_format($bytes / 1048576, 1, ',', ' ') . ' МБ';
    if ($bytes >= 1024) return number_format($bytes / 1024, 0, ',', ' ') . ' КБ';
    return $bytes . ' Б';
}
