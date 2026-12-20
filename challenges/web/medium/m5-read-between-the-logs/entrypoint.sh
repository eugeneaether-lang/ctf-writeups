#!/bin/sh
# M5 "Читальня" — boot seeding + flag isolation.
#
# The LFI primitive can read any file the web process can read. So the flag must NOT be:
#   * in the environment (env / /proc/self/environ would be a shortcut), and
#   * at a guessable path (the player must first discover where it lives).
#
# This script runs as the non-root `app` user (see Dockerfile) and:
#   1. writes the flag to a per-instance RANDOM filename under /var/lib/chitalnya/private,
#      mode 0444 (the web process reads it; the LFI has no write primitive to tamper with it);
#   2. records that path in the documented instance config /etc/chitalnya/instance.conf;
#   3. scrubs FLAG from the environment, then starts flag-watch.sh (applies a flag the platform
#      pushes later to /run/cyberflag.env) before exec'ing the PHP server.
set -eu

# NOTE: a `${FLAG:-DataCity{...}}` default would be mis-parsed by POSIX sh — the first
# `}` closes the expansion and the trailing `}` is appended, doubling the brace when FLAG is
# set. So resolve the default in two steps instead.
FLAG_VALUE="${FLAG:-}"
if [ -z "$FLAG_VALUE" ]; then
    FLAG_VALUE='FLAG_NOT_CONFIGURED'
fi

PRIV_DIR=/var/lib/chitalnya/private
CONF_DIR=/etc/chitalnya
mkdir -p "$PRIV_DIR" "$CONF_DIR"

# Idempotent across restarts: drop any key/config left from a previous boot (we own the dirs).
rm -rf "$PRIV_DIR"/*.key "$CONF_DIR"/profiles 2>/dev/null || true
mkdir -p "$CONF_DIR/profiles"

# Random, non-guessable filename per instance -> the flag path must be read from the config.
TOKEN="$(head -c 18 /dev/urandom | od -An -tx1 | tr -d ' \n')"
KEY_FILE="$PRIV_DIR/${TOKEN}.key"

printf '%s\n' "$FLAG_VALUE" > "$KEY_FILE"
chmod 0444 "$KEY_FILE"

cat > "$CONF_DIR/profiles/base.conf" <<EOF
[site]
title = Читальня
support_ext = 214
items_per_page = 20
language = ru
edition = Корпоративная
EOF
cat > "$CONF_DIR/profiles/active.conf" <<EOF
[profile]
name = branch-minsk
version = 1.8.0
[site]
items_per_page = 12
[license]
license_file = ${KEY_FILE}
EOF
chmod 0444 "$CONF_DIR/profiles/base.conf" "$CONF_DIR/profiles/active.conf"

# The flag is now only on disk (random path, recorded in the config). Remove it from env.
unset FLAG

# Started only now, as a fresh process, so its /proc/<pid>/environ (LFI-readable) has no FLAG.
/usr/local/bin/flag-watch.sh &

exec "$@"
