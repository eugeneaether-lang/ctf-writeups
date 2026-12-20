<?php use function Klyuchnitsa\Ui\{escape, icon}; ?>
<?php if ($corrected): ?>
<section class="shift-section"><h2>Ведомость подписана</h2>
<p class="shift-hint">Обе квитанции подтверждены. После исправления в указателе две ячейки.</p>
<div class="shift-pair"><?php foreach ($corrected as $address => $line): ?>
<article class="shift-slip"><div class="slip-meta"><span><?= escape($archive['addresses'][$address]) ?></span><span><?= escape($address) ?></span></div>
<h3><?= escape($line['name']) ?></h3><p><?= escape($line['plate']) ?> · <?= escape($line['seal']) ?></p><p>Ключей к выдаче · <?= (int) $line['keys'] ?></p></article>
<?php endforeach; ?></div><h3 class="shift-result-title">Код закрытия смены</h3><output class="shift-flag"><?= escape($flag) ?></output></section>
<?php else: ?>
<section class="shift-section"><h2>Вечерняя ведомость</h2>
<form method="post" action="/shift" class="shift-balance"><?= $token ?>
<label class="field">Акт расхождения<select name="incident" required><option value="">Выберите акт</option>
<?php $documents = array_keys($archive['journal']); $selectOptions(array_combine($documents, $documents), $proposal['incident'] ?? ''); ?></select></label>
<div class="shift-pair">
<?php foreach ($archive['receipts'] as $id => $receipt): $values = $proposal['receipts'][$id] ?? []; ?>
<fieldset class="shift-slip"><legend><?= escape($receipt['name']) ?> · <?= escape($id) ?></legend>
<label class="field">Заводской номер<select name="receipts[<?= escape($id) ?>][plate]" required><option value="">Выберите сейф</option><?php $plates = array_keys($archive['plan']); $selectOptions(array_combine($plates, $plates), $values['plate'] ?? ''); ?></select></label>
<label class="field">Адрес после переезда<select name="receipts[<?= escape($id) ?>][address]" required><option value="">Выберите зал</option><?php foreach ($archive['addresses'] as $address => $hall): ?><option value="<?= escape($address) ?>"<?= ($values['address'] ?? '') === $address ? ' selected' : '' ?>><?= escape($hall . ' · ' . $address) ?></option><?php endforeach; ?></select></label>
<label class="field">Номер пломбы<input name="receipts[<?= escape($id) ?>][seal]" required maxlength="20" value="<?= escape($values['seal'] ?? '') ?>"></label>
<label class="field">Количество ключей<input name="receipts[<?= escape($id) ?>][keys]" required type="number" min="0" max="9" value="<?= escape($values['keys'] ?? '') ?>"></label>
</fieldset><?php endforeach; ?></div>
<button class="button button--primary" name="action" value="close">Подписать ведомость <?= icon('check') ?></button>
</form></section>
<?php endif; ?>
