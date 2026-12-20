<?php
use function Klyuchnitsa\Ui\escape;
use function Klyuchnitsa\Ui\field;
use function Klyuchnitsa\Ui\initials;
?>
<div class="page-heading"><div><h1>Мой профиль</h1><p class="page-description">Как вас видят коллеги в карточках клиентов.</p></div></div>
<form class="record-form profile-form" method="post" action="/profile" data-submit-form novalidate>
    <input type="hidden" name="_token" value="<?= escape($csrf) ?>">
    <div class="record-form__main">
        <?php require __DIR__ . '/partials/errors.php'; ?>
        <div class="profile-identity"><span class="avatar avatar--large" aria-hidden="true"><?= escape(initials($user['name'])) ?></span><div><h2><?= escape($user['name']) ?></h2><p><?= escape($user['position']) ?></p></div></div>
        <div class="form-grid"><?php field($values, $errors, 'name', 'Имя и фамилия', ['required' => true, 'maxlength' => 100, 'autocomplete' => 'name', 'wide' => true]); ?><?php field($values, $errors, 'email', 'Рабочая почта', ['type' => 'email', 'required' => true, 'maxlength' => 254, 'autocomplete' => 'email', 'wide' => true]); ?><?php field($values, $errors, 'position', 'Должность', ['maxlength' => 80, 'autocomplete' => 'organization-title', 'wide' => true]); ?></div>
        <div class="form-actions"><button type="submit" class="button button--primary" data-busy-label="Сохраняем…">Сохранить профиль</button><a class="button button--secondary" href="/clients">К клиентам</a></div>
    </div>
    <aside class="form-aside"><h2>Ваше рабочее пространство</h2><dl><div><dt>Команда</dt><dd>Клиентское бюро</dd></div><div><dt>Роль</dt><dd>Менеджер по работе с клиентами</dd></div></dl><p class="form-aside__hint">Для изменения доступа обратитесь к администратору команды.</p></aside>
</form>
