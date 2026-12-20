<?php
use function Klyuchnitsa\Ui\escape;
use function Klyuchnitsa\Ui\icon;
use function Klyuchnitsa\Ui\initials;

$onPublicShift = $page === 'shift' && empty($user);
?>
<!doctype html>
<html lang="ru">
<head>
    <meta charset="utf-8">
    <meta name="viewport" content="width=device-width, initial-scale=1">
    <meta name="theme-color" content="#eef3f5">
    <meta name="description" content="Ключница — CRM для работы с клиентами. Контакты, история общения и следующие шаги команды.">
    <title><?= escape($title) ?> — Ключница</title>
    <link rel="icon" type="image/svg+xml" href="/assets/favicon.svg">
    <link rel="preload" href="/assets/fonts/ibm-plex-sans-cyrillic-400-normal.woff2" as="font" type="font/woff2" crossorigin>
    <link rel="stylesheet" href="/assets/app.css?v=2.1.0">
    <?php if ($page === 'shift'): ?><link rel="stylesheet" href="/assets/shift.css"><?php endif; ?>
    <script src="/assets/app.js?v=2.0.0" defer></script>
</head>
<body class="<?= $page === 'login' ? 'auth-page' : 'app-page' ?>">
<a class="skip-link" href="#main">Перейти к содержимому</a>
<?php if ($page !== 'login'): ?>
<header class="sidebar">
        <a href="<?= $onPublicShift ? '/shift' : '/clients' ?>" class="brand" aria-label="Ключница">
            <svg class="brand__mark" viewBox="0 0 32 32" fill="none" aria-hidden="true"><rect width="32" height="32" rx="4" fill="currentColor"/><path d="M9 9h6v5h8v9H9V9Zm6 0h8v5M9 18h14" stroke="#ffffff" stroke-width="1.5"/></svg>
            <span>Ключница</span>
        </a>
        <nav class="main-nav" aria-label="Основная навигация">
            <?php if (!$onPublicShift): ?><a href="/clients"<?= in_array($page, ['clients', 'client-form'], true) ? ' aria-current="page"' : '' ?>><?= icon('folder') ?>Клиенты</a><?php endif; ?>
            <?php if (!empty($shiftAvailable)): ?><a href="/shift"<?= $page === 'shift' ? ' aria-current="page"' : '' ?>><?= icon('calendar') ?>Смена</a><?php endif; ?>
            <?php if ($onPublicShift): ?><a href="/login"><?= icon('user') ?>Вход в CRM</a>
            <?php else: ?><a href="/profile"<?= $page === 'profile' ? ' aria-current="page"' : '' ?>><?= icon('user') ?>Профиль</a><?php endif; ?>
        </nav>
        <?php if (!empty($user)): ?>
        <details class="account-menu">
            <summary><span class="avatar"><?= escape(initials($user['name'])) ?></span><span class="account-menu__name"><?= escape($user['name']) ?></span><?= icon('chevron') ?></summary>
            <div class="account-menu__panel">
                <p><?= escape($user['email']) ?></p>
                <a href="/profile"><?= icon('user') ?>Мой профиль</a>
                <form method="post" action="/logout"><input type="hidden" name="_token" value="<?= escape($csrf) ?>"><button type="submit"><?= icon('logout') ?>Выйти из кабинета</button></form>
            </div>
        </details>
        <?php endif; ?>
</header>
<?php endif; ?>
<div class="<?= $page === 'login' ? 'auth-content' : 'app-content' ?>">
<main id="main" tabindex="-1" class="<?= $page === 'login' ? 'auth-layout' : 'main-wrap' ?>">
    <?php if (!empty($flash)): ?><div class="notice notice--success" role="status"><?= icon('check') ?><span><?= escape($flash) ?></span></div><?php endif; ?>
    <?php require __DIR__ . '/' . $page . '.php'; ?>
</main>
<?php if ($page !== 'login'): ?>
<footer class="footer"><span>Ключница · Работа с клиентами</span><span>Контакты и договорённости вашей команды</span></footer>
<?php endif; ?>
</div>
</body>
</html>
