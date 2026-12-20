#!/bin/sh
set -eu
umask 077
state=/var/lib/klyuchnitsa
mkdir -p "$LARAVEL_STORAGE_PATH/framework/cache/data" "$LARAVEL_STORAGE_PATH/framework/views"
if [ -z "${APP_KEY:-}" ]; then
    if [ ! -s "$state/app.key" ]; then
        key_tmp=$(mktemp "$state/key.XXXXXX")
        php -r 'echo "base64:", base64_encode(random_bytes(32)), PHP_EOL;' > "$key_tmp"
        ln "$key_tmp" "$state/app.key" || test -s "$state/app.key"
        rm -f "$key_tmp"
    fi
    APP_KEY=$(cat "$state/app.key")
    export APP_KEY
fi
touch "$DB_DATABASE"
php artisan migrate --force --no-interaction
php artisan db:seed --force --no-interaction
unset CRM_OPERATOR_PASSWORD
exec "$@"
