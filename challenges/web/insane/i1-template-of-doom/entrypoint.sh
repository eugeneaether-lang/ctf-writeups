#!/bin/sh
# Seed the recall code, start its rotation watcher, then run the editor as app.
set -eu

# NOTE: a `${FLAG:-DataCity{...}}` default is mis-parsed by POSIX sh (first `}` closes the
# expansion). Resolve the default in two steps.
FLAG_VALUE="${FLAG:-}"
if [ -z "$FLAG_VALUE" ]; then
    FLAG_VALUE='FLAG_NOT_CONFIGURED'
fi

rm -f /flag.txt 2>/dev/null || true
printf '%s\n' "$FLAG_VALUE" > /flag.txt
chmod 0444 /flag.txt
unset FLAG

/usr/local/bin/flag-watch.sh &

exec su-exec app:app "$@"
