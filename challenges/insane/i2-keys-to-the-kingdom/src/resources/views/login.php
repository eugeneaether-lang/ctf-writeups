<?php
use function Klyuchnitsa\Ui\escape;
use function Klyuchnitsa\Ui\icon;
?>
<a class="brand brand--auth" href="/login"><svg class="brand__mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect width="32" height="32" rx="4" fill="currentColor"/><path d="M9 9h6v5h8v9H9V9Zm6 0h8v5M9 18h14" stroke="#ffffff" stroke-width="1.5"/></svg><span>Ключница</span></a>
<section class="auth-form-area" aria-labelledby="login-title">
    <div class="auth-form">
        <h1 id="login-title">Вход в Ключницу</h1>
        <p class="page-description">Ваши клиенты, контакты и следующие шаги.</p>
        <?php require __DIR__ . '/partials/errors.php'; ?>
        <form method="post" action="/login" data-submit-form novalidate>
            <input type="hidden" name="_token" value="<?= escape($csrf) ?>">
            <div class="field"><label for="email">Рабочая почта</label><input id="email" name="email" type="email" value="<?= escape(isset($values['email']) ? $values['email'] : '') ?>" autocomplete="username" maxlength="254" required<?= isset($errors['email']) ? ' aria-invalid="true" aria-describedby="email-error"' : '' ?>><?php if (isset($errors['email'])): ?><p class="field-error" id="email-error"><?= escape($errors['email']) ?></p><?php endif; ?></div>
            <div class="field"><label for="password">Пароль</label><div class="password-field"><input id="password" name="password" type="password" autocomplete="current-password" maxlength="200" required<?= isset($errors['password']) ? ' aria-invalid="true" aria-describedby="password-error"' : '' ?>><button type="button" class="icon-button" data-password-toggle aria-controls="password" aria-label="Показать пароль" aria-pressed="false"><?= icon('eye') ?></button></div><?php if (isset($errors['password'])): ?><p class="field-error" id="password-error"><?= escape($errors['password']) ?></p><?php endif; ?></div>
            <button class="button button--primary auth-submit" type="submit" data-busy-label="Входим…">Войти в кабинет<?= icon('arrow-right') ?></button>
        </form>
        <p class="auth-help">Нет доступа? Обратитесь к администратору<br>вашего рабочего пространства.</p>
    </div>
    <p class="auth-copyright">© 2026 Ключница</p>
</section>
