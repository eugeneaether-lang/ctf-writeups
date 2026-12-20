#!/bin/sh
# Atomically install the code pushed by the platform for accepted manifests.
set -u

DROP=/run/cyberflag.env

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
    # replace the 0444 file (root owns it; no in-place write needed)
    printf '%s\n' "$value" > /flag.txt.new && chmod 0444 /flag.txt.new && mv -f /flag.txt.new /flag.txt \
        && echo "flag-watch: applied pushed flag"
done
