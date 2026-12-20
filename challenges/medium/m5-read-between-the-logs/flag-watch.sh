#!/bin/sh
# M5 "Читальня" — applies a flag the platform pushes into the running container.
#
# The platform docker-cp's `FLAG=<flag>` to /run/cyberflag.env. That path is
# public knowledge and the LFI reads anything the app user can, so the drop file must not linger:
# this loop takes the value, deletes the file, and rewrites the instance license key — the random
# path recorded in instance.conf, i.e. the same place the intended solve reads.
#
# entrypoint.sh starts this as a fresh process AFTER `unset FLAG`, with no arguments: its
# /proc/<pid>/environ and cmdline (both reachable through the LFI) carry neither the flag nor
# the key path.
set -u

DROP=/run/cyberflag.env
CONF=/etc/chitalnya/profiles/active.conf

while :; do
    sleep 1
    [ -f "$DROP" ] || continue
    value=$(sed -n 's/^FLAG=//p' "$DROP" | tail -n 1 | tr -d '\r')
    [ -n "$value" ] || continue          # docker cp still writing — retry next tick
    rm -f "$DROP"
    if ! printf '%s' "$value" | grep -Eq '^[A-Za-z0-9_]+\{[A-Za-z0-9_]+\}$'; then
        echo "flag-watch: malformed flag in $DROP, ignored" >&2
        continue
    fi
    key=$(sed -n 's/^license_file *= *//p' "$CONF")
    [ -n "$key" ] || continue
    printf '%s\n' "$value" > "$key.new" && chmod 0444 "$key.new" && mv -f "$key.new" "$key" \
        && echo "flag-watch: applied pushed flag"
done
