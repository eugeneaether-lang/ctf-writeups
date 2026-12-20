#!/bin/sh
# Fabricates the "leaked" repository that the Dockerfile bakes into the docroot (/app/public/.git).
#
# Story: the staff-panel credentials were hardcoded in config.php, then "removed" in a later
# commit by switching to environment variables. The deployment still uses the very same values
# (PANEL_USER / PANEL_PASS), so recovering them from history logs you into /panel.
#
# Contract with solution/solve.py:
#   - commits are reachable through the reflog (.git/logs/HEAD);
#   - one commit's root tree has config.php with  $panel_user = '...';  $panel_pass = '...';
#   - objects stay LOOSE (no gc / no pack) so the repo can be walked over plain HTTP.
#
# Photos under assets/img/ are ignored by the fabricated repo (deployed separately), which keeps
# the leaked .git small.
#
# Inputs (env): PANEL_USER, PANEL_PASS, CTX (dir containing public/). Output: /repo/.git
set -eu
: "${PANEL_USER:?}" "${PANEL_PASS:?}" "${CTX:?}"

REPO=/repo
SRC="$CTX/public"
rm -rf "$REPO"
mkdir -p "$REPO"
cd "$REPO"

git init -q -b main
git config gc.auto 0
git config core.fileMode false

# commit <ISO date> <author name> <email> <message>
commit() {
  GIT_AUTHOR_NAME="$2" GIT_AUTHOR_EMAIL="$3" GIT_AUTHOR_DATE="$1" \
  GIT_COMMITTER_NAME="$2" GIT_COMMITTER_EMAIL="$3" GIT_COMMITTER_DATE="$1" \
    git commit -q -m "$4"
}
DEV1="Павел Жук";          MAIL1="p.zhuk@svetoch.by"
DEV2="Кирилл Станкевич";   MAIL2="k.stankevich@svetoch.by"

# 1. placeholder page
cat > index.html <<'HTML'
<!doctype html>
<html lang="ru">
<head><meta charset="utf-8"><title>Светоч — сайт в разработке</title></head>
<body><p>Сайт ООО «Светоч» в разработке. Телефон: +375 (17) 336-18-40.</p></body>
</html>
HTML
printf 'User-agent: *\nDisallow:\n' > robots.txt
git add -A
commit "2026-03-02T11:14:00+03:00" "$DEV1" "$MAIL1" "Заглушка на время разработки"

# 2. first landing (without the news block yet)
printf 'assets/img/\n*.log\n.DS_Store\n' > .gitignore
mkdir -p assets
cp "$SRC/assets/style.css" "$SRC/assets/favicon.svg" assets/
sed '/id="news"/,/<\/section>/d' "$SRC/index.html" > index.html
git add -A
commit "2026-03-10T18:42:00+03:00" "$DEV1" "$MAIL1" "Лендинг: первая версия"

# 3. staff panel access — credentials hardcoded (the leak)
cat > config.php <<PHP
<?php
// Доступ в панель сотрудника (/panel)
\$panel_user = '${PANEL_USER}';
\$panel_pass = '${PANEL_PASS}';
PHP
git add -A
commit "2026-03-12T21:05:00+03:00" "$DEV2" "$MAIL2" "Панель сотрудника: вход по логину и паролю"

# 4. robots tweak
cp "$SRC/robots.txt" robots.txt
git add -A
commit "2026-03-13T10:20:00+03:00" "$DEV2" "$MAIL2" "robots: закрыть служебные разделы"

# 5. the "fix": credentials moved to the environment (same values stay in use)
cat > config.php <<'PHP'
<?php
// Доступ в панель сотрудника (/panel). Значения задаются в окружении сервера.
$panel_user = getenv('PANEL_USER');
$panel_pass = getenv('PANEL_PASS');
PHP
git add -A
commit "2026-04-15T09:31:00+03:00" "$DEV2" "$MAIL2" "Убрать пароль панели из репозитория, брать из окружения"

# 6. current landing
cp "$SRC/index.html" index.html
cp "$SRC/assets/style.css" assets/style.css
git add -A
commit "2026-09-18T16:08:00+03:00" "$DEV1" "$MAIL1" "Главная: новости, объекты с фото, блок «Как это работает»"

# sanity: the leak is in history, and objects are loose
git log --oneline | grep -q "Панель сотрудника"
test -z "$(find .git/objects/pack -name '*.pack' 2>/dev/null)"
