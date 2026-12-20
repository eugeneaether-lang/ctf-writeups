<?php use function Klyuchnitsa\Ui\{escape, icon}; ?>
<section class="shift-section"><h2>Рабочая копия</h2><p class="shift-hint">Загрузка снимка сбросит внесённые в рабочую копию изменения.</p>
<form method="post" action="/shift" class="shift-toolbar"><?= $token ?>
<label class="field">Снимок реестра<select name="snapshot"><?php $selectOptions(array_map(fn ($item) => $item['label'], $archive['snapshots']), $snapshot); ?></select></label>
<button class="button button--secondary" name="action" value="start">Загрузить снимок</button></form>
<div class="shift-heading"><h3>Указатель кассы</h3><span class="shift-count">Карточек в указателе · <?= count($replay->index) ?> из <?= count($replay->rows) ?></span></div>
<div class="shift-scroll" tabindex="0" role="region" aria-label="Указатель кассы"><table class="shift-table"><thead><tr><th>Адрес</th><th>Заводской номер</th><th>Квитанция</th><th>Пломба</th><th>Ключи</th><th>Последний акт</th></tr></thead><tbody>
<?php foreach ($replay->index as $address => $plate): $row = $replay->rows[$plate]; ?>
<tr><th><?= escape($address) ?></th><td><?= escape($plate) ?></td><td><?= escape($row['receipt']) ?><small><?= escape($archive['receipts'][$row['receipt']]['name'] ?? 'Архивная квитанция') ?></small></td><td><?= escape($row['seal']) ?></td><td><?= (int) $row['keys'] ?></td><td><?= escape($row['head']) ?></td></tr>
<?php endforeach; ?></tbody></table></div></section>
<section class="shift-section"><h2>Лента реконструкции</h2>
<?php if ($steps): ?><ol class="shift-trace"><?php foreach ($steps as $doc): $entry = $archive['journal'][$doc]; ?>
<li><strong><?= escape($doc) ?></strong> · <?= escape($operations[$entry['kind']]) ?> · <?= escape($entry['value']) ?></li><?php endforeach; ?></ol>
<?php else: ?><p class="shift-hint">К снимку ещё не применяли акты.</p><?php endif; ?>
<form method="post" action="/shift" class="shift-toolbar"><?= $token ?>
<label class="field">Документ журнала<select name="document"><option value="">Выберите акт</option><?php foreach ($archive['journal'] as $doc => $entry): if (in_array($doc, $steps, true)) { continue; } ?>
<option value="<?= escape($doc) ?>"><?= escape($doc . ' · ' . $entry['time'] . ' · ' . $operations[$entry['kind']]) ?></option><?php endforeach; ?></select></label>
<button class="button button--primary" name="action" value="apply">Применить акт</button>
<?php if ($steps): ?><button class="button button--secondary" name="action" value="undo">Отменить шаг</button><?php endif; ?>
</form></section>
<a class="button button--secondary" href="/shift?tab=balance">Перейти к вечерней сверке <?= icon('arrow-right') ?></a>
