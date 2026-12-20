#!/bin/sh
# M6 "Upload & Pray" — applies a flag the platform pushes into the running container.
#
# The platform docker-cp's `FLAG=<flag>` to /run/cyberflag.env. This loop,
# running as root like the entrypoint that starts it, moves the value into /flag.txt (root-owned
# 0444, the file the web shell is meant to read) and deletes the drop file, so /flag.txt stays the
# single source. Started AFTER `unset FLAG`, so its environment is clean.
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
    # cap_drop: ALL leaves no DAC_OVERRIDE, so replace the 0444 file instead of writing into it.
    printf '%s\n' "$value" > /flag.txt.new && chmod 0444 /flag.txt.new && mv -f /flag.txt.new /flag.txt \
        && echo "flag-watch: applied pushed flag"
done
