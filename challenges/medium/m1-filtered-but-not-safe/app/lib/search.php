<?php
// The live search is parameterized. A saved criterion is executed later by the print workflow.
function sanitize(string $q): string
{
    return str_ireplace(['union', 'select'], '', $q);
}

function searchBooks(string $title): array
{
    $stmt = db()->prepare('SELECT id, title, author, year, shelf FROM books WHERE title LIKE ? ORDER BY year DESC LIMIT 100');
    $like = '%' . $title . '%';
    $stmt->bind_param('s', $like);
    $stmt->execute();
    $result = $stmt->get_result();
    return $result ? $result->fetch_all(MYSQLI_ASSOC) : [];
}

function runSearch(string $raw): array
{
    $filtered = sanitize($raw);
    $sql = "SELECT id, title, author, year, shelf FROM books WHERE title LIKE '%" . $filtered . "%' ORDER BY year DESC LIMIT 100";
    $conn = db();
    $res = $conn->query($sql);
    if ($res === false) return [[], $sql, 'Не удалось сформировать печатный лист.'];
    $rows = $res->fetch_all(MYSQLI_ASSOC);
    $res->free();
    return [$rows, $sql, null];
}

function saveCollection(string $title, string $criterion): int
{
    $stmt = collectionDb()->prepare('INSERT INTO collections (title, criterion) VALUES (?, ?)');
    $stmt->bind_param('ss', $title, $criterion);
    $stmt->execute();
    return $stmt->insert_id;
}

function collections(): array
{
    $result = collectionDb()->query('SELECT id, title, criterion, created_at FROM collections ORDER BY id DESC');
    return $result ? $result->fetch_all(MYSQLI_ASSOC) : [];
}

function findCollection(int $id): ?array
{
    $stmt = collectionDb()->prepare('SELECT id, title, criterion, created_at FROM collections WHERE id = ?');
    $stmt->bind_param('i', $id);
    $stmt->execute();
    $row = $stmt->get_result()->fetch_assoc();
    return $row ?: null;
}

function deleteCollection(int $id): void
{
    $stmt = collectionDb()->prepare('DELETE FROM collections WHERE id = ?');
    $stmt->bind_param('i', $id);
    $stmt->execute();
}
