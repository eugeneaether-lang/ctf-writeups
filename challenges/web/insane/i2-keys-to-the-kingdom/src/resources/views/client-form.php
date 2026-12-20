<?php
use function Klyuchnitsa\Ui\escape;
use function Klyuchnitsa\Ui\url;
use function Klyuchnitsa\Ui\icon;
use function Klyuchnitsa\Ui\field;
use function Klyuchnitsa\Ui\statusLabel;
?>
<a class="back-link text-link" href="<?= escape($backUrl) ?>"><?= icon('arrow-left') ?><?= $editing ? 'К карточке клиента' : 'К списку клиентов' ?></a>
<div class="page-heading"><div><h1><?= $editing ? 'Редактирование клиента' : 'Новый клиент' ?></h1><p class="page-description"><?= $editing ? 'Актуальные контакты помогут команде продолжить разговор.' : 'Начните с компании и контактного лица. Остальное можно добавить позже.' ?></p></div></div>
<form class="record-form" method="post" action="<?= escape($formAction) ?>" data-submit-form novalidate>
    <input type="hidden" name="_token" value="<?= escape($csrf) ?>">
    <div class="record-form__main">
        <?php require __DIR__ . '/partials/errors.php'; ?>
        <p class="required-help"><span class="required" aria-hidden="true">*</span> Обязательные поля</p>
        <fieldset><legend>О компании</legend><div class="form-grid">
            <?php field($values, $errors, 'company', 'Название компании', ['required' => true, 'maxlength' => 120, 'autocomplete' => 'organization', 'wide' => true]); ?>
            <?php field($values, $errors, 'industry', 'Сфера деятельности', ['maxlength' => 80]); ?>
            <?php field($values, $errors, 'city', 'Город', ['maxlength' => 80, 'autocomplete' => 'address-level2']); ?>
        </div></fieldset>
        <fieldset><legend>Контактное лицо</legend><div class="form-grid">
            <?php field($values, $errors, 'contact', 'Имя и фамилия', ['required' => true, 'maxlength' => 100, 'autocomplete' => 'name']); ?>
            <?php field($values, $errors, 'position', 'Должность', ['maxlength' => 80, 'autocomplete' => 'organization-title']); ?>
            <?php field($values, $errors, 'email', 'Электронная почта', ['required' => true, 'type' => 'email', 'maxlength' => 254, 'autocomplete' => 'email']); ?>
            <?php field($values, $errors, 'phone', 'Телефон', ['type' => 'tel', 'maxlength' => 40, 'autocomplete' => 'tel']); ?>
        </div></fieldset>
        <fieldset><legend>Следующий шаг</legend><div class="form-grid">
            <div class="field"><label for="status">Статус клиента</label><select id="status" name="status"<?= isset($errors['status']) ? ' aria-invalid="true" aria-describedby="status-error"' : '' ?>><?php foreach (['new', 'active', 'archived'] as $state): ?><option value="<?= $state ?>"<?= $values['status'] === $state ? ' selected' : '' ?>><?= escape(statusLabel($state)) ?></option><?php endforeach; ?></select><?php if (isset($errors['status'])): ?><p class="field-error" id="status-error"><?= escape($errors['status']) ?></p><?php endif; ?></div>
            <?php field($values, $errors, 'next_contact', 'Дата следующего контакта', ['type' => 'date', 'min' => '2000-01-01', 'max' => '2099-12-31']); ?>
            <?php field($values, $errors, 'next_action', 'О чём договорились', ['maxlength' => 200, 'wide' => true]); ?>
        </div></fieldset>
        <div class="form-actions"><button class="button button--primary" type="submit" data-busy-label="Сохраняем…"><?= $editing ? 'Сохранить изменения' : 'Добавить клиента' ?></button><a class="button button--secondary" href="<?= escape($backUrl) ?>">Отмена</a></div>
    </div>
    <aside class="form-aside"><h2>Карточка клиента</h2><p>Контакты, история общения и рабочие заметки будут доступны команде в одном досье.</p><dl><div><dt>Ответственный</dt><dd><?= escape($user['name']) ?></dd></div><?php if ($editing): ?><div><dt>Номер карточки</dt><dd>КЛ-<?= (int) $values['id'] ?></dd></div><?php endif; ?></dl><p class="form-aside__hint">Сначала сохраните карточку, затем добавьте подробности во вкладке «Заметки».</p></aside>
</form>
