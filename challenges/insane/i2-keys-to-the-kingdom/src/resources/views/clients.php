<?php
use function Klyuchnitsa\Ui\escape;
use function Klyuchnitsa\Ui\url;
use function Klyuchnitsa\Ui\icon;
use function Klyuchnitsa\Ui\statusLabel;
use function Klyuchnitsa\Ui\dateLabel;
use function Klyuchnitsa\Ui\companyMeta;
use function Klyuchnitsa\Ui\clientCountLabel;
$listUrl = url('/clients', $filters);
$tabNames = ['all' => 'Все клиенты', 'active' => 'В работе', 'new' => 'Новые', 'archived' => 'Архив'];
?>
<?php if ($standalone): ?>
<a class="back-link text-link" href="<?= escape($listUrl) ?>"><?= icon('arrow-left') ?>К списку клиентов</a>
<section class="client-record" id="client-panel" aria-labelledby="client-name">
    <?php require __DIR__ . '/partials/client.php'; ?>
</section>
<?php else: ?>
<div class="page-heading"><div><h1 class="page-title">Клиенты<span class="heading-count"><?= (int) $totalCount ?></span></h1><p class="page-description">Компании, контактные лица и история работы.</p></div><a class="button button--primary" href="<?= escape(url('/clients/new', $filters)) ?>"><?= icon('plus') ?>Добавить клиента</a></div>
<div class="workspace">
    <section class="register" aria-label="Реестр клиентов">
        <nav class="filter-tabs" aria-label="Фильтр по статусу"><?php foreach ($tabNames as $value => $label): ?><a href="<?= escape(url('/clients', array_merge($filters, ['status' => $value, 'page' => 1]))) ?>"<?= $filters['status'] === $value ? ' aria-current="page"' : '' ?>><?= escape($label) ?><span><?= (int) $counts[$value] ?></span></a><?php endforeach; ?></nav>
        <form class="search-toolbar" method="get" action="/clients" role="search" aria-label="Поиск клиентов">
            <input type="hidden" name="status" value="<?= escape($filters['status']) ?>"><input type="hidden" name="sort" value="<?= escape($filters['sort']) ?>"><input type="hidden" name="dir" value="<?= escape($filters['dir']) ?>">
            <label class="search-field" for="q"><?= icon('search') ?><span class="sr-only">Имя, компания или почта</span><input id="q" name="q" type="search" value="<?= escape($filters['q']) ?>" placeholder="Имя, компания или почта" maxlength="100" autocomplete="off"></label>
            <button class="button button--secondary" type="submit">Найти</button>
        </form>
        <?php if ($filters['q'] !== ''): ?><div class="search-context"><span>Поиск: <strong><?= escape($filters['q']) ?></strong></span><a href="<?= escape(url('/clients', array_merge($filters, ['q' => '', 'page' => 1]))) ?>"><?= icon('close') ?>Сбросить поиск</a></div><?php endif; ?>
        <?php if ($clients): ?>
        <div class="table-wrap"><table class="client-table"><caption class="sr-only">Клиенты: <?= (int) $resultCount ?>. Выберите компанию, чтобы открыть карточку.</caption><thead><tr>
            <?php foreach (['company' => 'Компания', 'contact' => 'Контакт', 'status' => 'Статус', 'updated' => 'Обновлено'] as $key => $label): ?>
            <th scope="col" class="column-<?= escape($key) ?>"<?= $filters['sort'] === $key ? ' aria-sort="' . ($filters['dir'] === 'asc' ? 'ascending' : 'descending') . '"' : '' ?>><a href="<?= escape(url('/clients', array_merge($filters, ['sort' => $key, 'dir' => $filters['sort'] === $key && $filters['dir'] === 'asc' ? 'desc' : 'asc', 'page' => 1]))) ?>"><?= escape($label) ?><?= icon('sort') ?></a></th>
            <?php endforeach; ?>
        </tr></thead><tbody><?php foreach ($clients as $client): ?><tr>
            <td class="column-company"><a class="company-link" href="<?= escape(url('/clients/' . $client['id'], $filters)) ?>"><span class="company-name"><?= escape($client['company']) ?></span><?php if (companyMeta($client) !== ''): ?><span class="company-meta"><?= escape(companyMeta($client)) ?></span><?php endif; ?><span class="mobile-contact"><?= escape($client['contact']) ?></span></a></td>
            <td class="column-contact"><span class="contact-name"><?= escape($client['contact']) ?></span><?php if ($client['position'] !== ''): ?><span class="cell-secondary"><?= escape($client['position']) ?></span><?php endif; ?></td>
            <td class="column-status"><span class="status status--<?= escape($client['status']) ?>"><span class="status__dot" aria-hidden="true"></span><?= escape(statusLabel($client['status'])) ?></span></td>
            <td class="column-updated"><?= escape(dateLabel($client['updated'])) ?><span class="cell-secondary"><?= escape($client['owner']) ?></span></td>
        </tr><?php endforeach; ?></tbody></table></div>
        <div class="register-footer"><span><?= (int) $rangeStart ?>–<?= (int) $rangeEnd ?> из <?= (int) $resultCount ?> <?= clientCountLabel($resultCount) ?></span><nav class="pagination" aria-label="Страницы клиентов"><?php for ($number = 1; $number <= $pageCount; $number++): ?><a href="<?= escape(url('/clients', array_merge($filters, ['page' => $number]))) ?>"<?= (int) $filters['page'] === $number ? ' aria-current="page"' : '' ?> aria-label="Страница <?= $number ?>"><?= $number ?></a><?php endfor; ?></nav></div>
        <?php else: ?>
        <div class="empty-state"><?= icon($totalCount ? 'search' : 'folder') ?><h2><?= $totalCount ? 'Клиенты не найдены' : 'Здесь будут ваши клиенты' ?></h2><p><?= $totalCount ? 'Попробуйте другое имя или вернитесь ко всем клиентам.' : 'Добавьте первую компанию, чтобы сохранить её контакты и договорённости.' ?></p><a class="button button--secondary" href="<?= $totalCount ? '/clients' : '/clients/new' ?>"><?= $totalCount ? 'Показать всех клиентов' : 'Добавить клиента' ?></a></div>
        <?php endif; ?>
    </section>
</div>
<?php endif; ?>
