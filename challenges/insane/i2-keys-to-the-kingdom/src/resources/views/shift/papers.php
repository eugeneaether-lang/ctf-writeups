<?php use function Klyuchnitsa\Ui\{escape, icon}; ?>
<section class="shift-section"><div class="shift-heading"><h2>Квитанции на выдачу</h2><a href="/shift/archive" download>Скачать дело в JSON</a></div>
<div class="shift-pair">
<?php foreach ($archive['receipts'] as $number => $receipt): ?>
    <article class="shift-slip"><div class="slip-meta"><span>Касса <?= escape($receipt['office']) ?></span><span><?= escape($number) ?></span></div>
        <h3><?= escape($receipt['name']) ?></h3><p>Именной ключ от ячейки № <?= escape($receipt['number']) ?></p>
        <div class="slip-sign"><?= icon('check') ?>Подпись кассира подтверждена</div>
    </article>
<?php endforeach; ?></div></section>
<section class="shift-section"><h2>Акты передачи смены</h2>
<div class="shift-scroll" tabindex="0" role="region" aria-label="Акты передачи"><table class="shift-table">
<thead><tr><th>Заводской номер</th><th>План переезда</th><th>Последний акт по корешку</th><th>Ключей по описи зала</th></tr></thead><tbody>
<?php foreach ($archive['plan'] as $plate => $address): ?><tr><th><?= escape($plate) ?></th><td><?= escape($archive['addresses'][$address]) ?> · <?= escape($address) ?></td><td><?= escape($archive['closing'][$plate]) ?></td><td><?= (int) $archive['inventory'][$address] ?></td></tr><?php endforeach; ?>
</tbody></table></div></section>
<section class="shift-section"><h2>Журнал отделений</h2>
<div class="shift-scroll" tabindex="0" role="region" aria-label="Журнал отделений"><table class="shift-table shift-journal">
<thead><tr><th>Документ<small>Время по часам кассы</small></th><th>Карточка</th><th>Операция</th><th>Предыдущий акт</th><th>Встречный акт</th></tr></thead><tbody>
<?php foreach ($archive['journal'] as $document => $entry): ?>
<tr><th><?= escape($document) ?><small><?= escape($entry['desk']) ?> · <?= escape($entry['time']) ?></small></th>
<td><?= escape($entry['plate']) ?></td><td><?= escape($operations[$entry['kind']]) ?><small><?= ($entry['kind'] === 'keys' && $entry['value'] > 0 ? '+' : '') . escape($entry['value']) ?></small></td>
<td><?= escape($entry['previous']) ?></td><td><?= escape($entry['witness'] ?? '—') ?></td></tr>
<?php endforeach; ?></tbody></table></div></section>
<a class="button button--primary" href="/shift?tab=restore">Открыть рабочую копию <?= icon('arrow-right') ?></a>
