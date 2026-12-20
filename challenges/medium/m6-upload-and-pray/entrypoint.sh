#!/bin/sh
# M6 "Upload & Pray" — RCE flag isolation.
#
# Runs as root (PID 1) so Apache can later drop its workers to www-data. Before Apache starts:
#   1. seed the flag into /flag.txt, OUTSIDE the web root, 0444 — the unprivileged www-data
#      worker (where an uploaded web shell runs) can read it but cannot overwrite it;
#   2. scrub FLAG from the environment so env / /proc/self/environ is not a shortcut;
#   3. best-effort wipe of the uploads dir so no shell survives a restart;
#   4. start flag-watch.sh, which moves a flag the platform pushes later (/run/cyberflag.env)
#      into /flag.txt.
#
# No chown/DAC_OVERRIDE is needed (the container runs with cap_drop: ALL): root already owns
# "/", /flag.txt is recreated after an rm so a prior 0444 file is no obstacle, and uploads is a
# tmpfs the worker can write.
set -eu

# NOTE: `${FLAG:-DataCity{...}}` is mis-parsed by POSIX sh (the first `}` closes the
# expansion, the trailing `}` is appended). Resolve the default in two steps instead.
FLAG_VALUE="${FLAG:-}"
if [ -z "$FLAG_VALUE" ]; then
    FLAG_VALUE='FLAG_NOT_CONFIGURED'
fi

rm -f /flag.txt 2>/dev/null || true
printf '%s\n' "$FLAG_VALUE" > /flag.txt
chmod 0444 /flag.txt
unset FLAG

rm -rf /var/www/html/uploads/* /var/www/html/uploads/.[!.]* 2>/dev/null || true

/usr/local/bin/flag-watch.sh &

exec "$@"
