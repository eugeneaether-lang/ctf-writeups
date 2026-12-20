#!/bin/sh
set -eu
umask 077
drop=/run/cyberflag.env
pending=/run/.klyuchnitsa-pending
target=/run/klyuchnitsa.flag

publish() {
    printf '%s\n' "$1" > "$target.new"
    chmod 0444 "$target.new"
    mv -f "$target.new" "$target"
}

if [ "${1:-}" = "--watch" ]; then
    while sleep 1; do
        # Claim each delivery before reading so a later push keeps its own file.
        if [ -f "$drop" ]; then
            mv -f "$drop" "$pending" || continue
        fi
        [ -f "$pending" ] || continue
        value=$(LC_ALL=C sed -En '1s/^FLAG=(DataCity\{[A-Za-z0-9_]+\})\r?$/\1/p' "$pending")
        [ -n "$value" ] || continue
        publish "$value"
        rm -f "$pending"
    done
    exit 0
fi

# A recreated container can inherit the previous container's /run volume.
rm -f "$drop" "$pending" "$target.new"
value=${FLAG:-}
[ -n "$value" ] || value='FLAG_NOT_CONFIGURED'
unset FLAG
publish "$value"
unset value
env -u APP_KEY -u CRM_OPERATOR_PASSWORD "$0" --watch &
exec setpriv --reuid=www-data --regid=www-data --clear-groups /usr/local/bin/klyuchnitsa "$@"
