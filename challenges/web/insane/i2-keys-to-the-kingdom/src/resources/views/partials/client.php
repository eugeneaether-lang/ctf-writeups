<?php
use function Klyuchnitsa\Ui\escape;
use function Klyuchnitsa\Ui\url;
use function Klyuchnitsa\Ui\icon;
use function Klyuchnitsa\Ui\initials;
use function Klyuchnitsa\Ui\statusLabel;
use function Klyuchnitsa\Ui\dateLabel;
use function Klyuchnitsa\Ui\companyMeta;
?>
<header class="record-header">
    <span class="company-monogram" aria-hidden="true"><?= escape(initials($selected['company'])) ?></span>
    <div class="record-identity"><h1 id="client-name"><?= escape($selected['company']) ?></h1><?php if (companyMeta($selected) !== ''): ?><p><?= escape(companyMeta($selected)) ?></p><?php endif; ?><span class="record-number">Карточка КЛ-<?= (int) $selected['id'] ?></span></div>
    <div class="record-actions"><span class="status status--<?= escape($selected['status']) ?>"><span class="status__dot" aria-hidden="true"></span><?= escape(statusLabel($selected['status'])) ?></span><a class="button button--secondary" href="<?= escape(url('/clients/' . $selected['id'] . '/edit', array_merge($filters, ['tab' => $tab]))) ?>"><?= icon('edit') ?>Редактировать</a></div>
</header>
<nav class="record-tabs" aria-label="Разделы карточки клиента"><?php foreach (['contacts' => 'Контакты', 'history' => 'История', 'notes' => 'Заметки'] as $value => $label): ?><a href="<?= escape(url('/clients/' . $selected['id'], array_merge($filters, ['tab' => $value]))) ?>"<?= $tab === $value ? ' aria-current="page"' : '' ?>><?= escape($label) ?></a><?php endforeach; ?></nav>
<div class="record-body">
    <div class="record-content">
        <?php if ($tab === 'contacts'): ?>
        <h2>Контактные данные</h2>
        <dl class="contact-details"><div><dt>Контактное лицо</dt><dd><?= escape($selected['contact']) ?><?php if ($selected['position'] !== ''): ?><span><?= escape($selected['position']) ?></span><?php endif; ?></dd></div><div><dt>Электронная почта</dt><dd><a href="mailto:<?= escape($selected['email']) ?>"><?= escape($selected['email']) ?></a></dd></div><div><dt>Телефон</dt><dd><?= $selected['phone'] !== '' ? escape($selected['phone']) : 'Не указан' ?></dd></div><div><dt>Ответственный</dt><dd><?= escape($selected['owner']) ?></dd></div></dl>
        <section class="recent-events" aria-labelledby="recent-events-title"><h2 id="recent-events-title">Последние события</h2><ol class="history-list"><?php foreach (array_reverse(array_slice($selected['history'], -2)) as $entry): ?><li><span class="history-date"><?= escape(dateLabel($entry['date'], true)) ?> · <?= escape($entry['author']) ?></span><p><?= escape($entry['text']) ?></p></li><?php endforeach; ?></ol><a class="text-link" href="<?= escape(url('/clients/' . $selected['id'], array_merge($filters, ['tab' => 'history']))) ?>">Вся история<?= icon('arrow-right') ?></a></section>
        <?php elseif ($tab === 'history'): ?>
        <h2>История общения</h2>
        <?php if (!empty($selected['history'])): ?><ol class="history-list"><?php foreach (array_reverse($selected['history']) as $entry): ?><li><span class="history-date"><?= escape(dateLabel($entry['date'], true)) ?> · <?= escape($entry['author']) ?></span><p><?= escape($entry['text']) ?></p></li><?php endforeach; ?></ol><?php else: ?><div class="panel-empty"><p>История пока пуста. Здесь появятся изменения карточки и сохранённые заметки.</p></div><?php endif; ?>
        <?php else: ?>
        <h2>Заметки команды</h2>
        <form method="post" action="<?= escape(url('/clients/' . $selected['id'] . '/notes', $filters)) ?>" data-submit-form novalidate>
            <input type="hidden" name="_token" value="<?= escape($csrf) ?>">
            <?php require __DIR__ . '/errors.php'; ?>
            <div class="field"><label for="notes">Рабочие заметки</label><p class="field-hint" id="notes-hint">Договорённости и детали для следующего разговора.</p><textarea id="notes" name="notes" rows="8" maxlength="2000" aria-describedby="notes-hint<?= isset($errors['notes']) ? ' notes-error' : '' ?>"<?= isset($errors['notes']) ? ' aria-invalid="true"' : '' ?>><?= escape(isset($values['notes']) ? $values['notes'] : $selected['notes']) ?></textarea><?php if (isset($errors['notes'])): ?><p class="field-error" id="notes-error"><?= escape($errors['notes']) ?></p><?php endif; ?></div><button type="submit" class="button button--primary notes-submit" data-busy-label="Сохраняем…">Сохранить заметки</button>
        </form>
        <?php endif; ?>
    </div>
    <section class="record-summary" aria-labelledby="next-contact-title"><h2 id="next-contact-title"><?= icon('calendar') ?>Следующий контакт</h2><p class="next-contact-date"><?= escape(dateLabel($selected['next_contact'], true)) ?></p><p class="next-action"><?= escape($selected['next_action'] ?: 'Договоритесь о следующем шаге с клиентом.') ?></p><dl><div><dt>Ответственный</dt><dd><?= escape($selected['owner']) ?></dd></div><div><dt>Карточка обновлена</dt><dd><?= escape(dateLabel($selected['updated'], true)) ?></dd></div></dl></section>
</div>
