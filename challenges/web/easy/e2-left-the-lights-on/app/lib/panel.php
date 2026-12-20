<?php
// Staff panel. Credentials come from the environment (PANEL_USER / PANEL_PASS) — the very values
// a developer once hardcoded and later "removed" from the repo. The removal was cosmetic: the
// deployment still trusts them, so recovering them from git history logs you straight in.
// The flag itself is per-team: from /run/cyberflag.env once the platform has pushed a new one
// into this running container (docker cp), otherwise from FLAG. A file
// left in the /run volume by an earlier container is cleared at boot by the Dockerfile CMD.

function current_flag(): string
{
    $env = @file_get_contents('/run/cyberflag.env');
    if (is_string($env) && preg_match('/^FLAG=(.*)$/m', $env, $m) && trim($m[1]) !== '') {
        return trim($m[1]);
    }
    return trim(getenv('FLAG') ?: 'FLAG_NOT_CONFIGURED');
}

$USER = getenv('PANEL_USER') ?: 'deploy';
$PASS = getenv('PANEL_PASS') ?: '';

$err = '';
$prefillUser = '';

if ($_SERVER['REQUEST_METHOD'] === 'POST') {
    $u = (string)($_POST['username'] ?? '');
    $p = (string)($_POST['password'] ?? '');
    $prefillUser = $u;
    if ($PASS !== '' && hash_equals($USER, $u) && hash_equals($PASS, $p)) {
        $flag = e(current_flag());
        $body = <<<HTML
<div class="panelwrap">
  <div class="panelcard">
    <h1>Стенд на Тимирязева</h1>
    <p class="lede">Ключ мониторинга</p>
    <div class="flagbox">
      <div class="flag">{$flag}</div>
    </div>
    <a class="backlink" href="/">Вернуться на сайт</a>
  </div>
</div>
HTML;
        echo layout('Панель', $body);
        return;
    }
    $err = 'Неверный логин или пароль.';
}

$alert = $err ? '<div class="alert" role="alert">' . e($err) . '</div>' : '';
$uval = e($prefillUser);
$body = <<<HTML
<div class="panelwrap">
  <div class="panelcard">
    <h1>Доступ к стенду на Тимирязева</h1>
    <p class="lede">Вход для сотрудников, которые проверяют испытательный стенд освещения.</p>
    {$alert}
    <form method="post" action="/panel" autocomplete="off">
      <div class="field">
        <label for="u">Логин</label>
        <input id="u" name="username" value="{$uval}" placeholder="логин" required maxlength="64">
      </div>
      <div class="field">
        <label for="p">Пароль</label>
        <input id="p" name="password" type="password" placeholder="••••••••" required maxlength="128">
      </div>
      <button class="btn btn--dark" type="submit">Войти</button>
    </form>
    <a class="backlink" href="/">На главную</a>
  </div>
</div>
HTML;
echo layout('Панель сотрудника', $body);
