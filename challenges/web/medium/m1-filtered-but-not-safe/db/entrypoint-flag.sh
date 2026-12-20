#!/bin/bash
# Stock MySQL entrypoint + a watcher for flags delivered after the container was created.
#
# The platform issues a per-team flag and, for a running container, copies it to
# /run/cyberflag.env (`FLAG=...`). This DB is deliberately NOT recreated by the platform
# (no cyberflag.managed label): recreating it would lose its compose alias `db` and its
# MYSQL_* env. Instead, this watcher notices the file and replaces the flag row in
# library.service_notes. The initial row still comes from $FLAG via initdb (02-flag.sh).
set -e

FLAG_FILE=/run/cyberflag.env

watch_flag() {
  local applied="" value
  while true; do
    sleep 5
    [ -r "$FLAG_FILE" ] || continue
    value=$(sed -n 's/^FLAG=//p' "$FLAG_FILE" | tail -n 1 | tr -d '\r')
    [ -n "$value" ] && [ "$value" != "$applied" ] || continue
    if ! [[ "$value" =~ ^[A-Za-z0-9_]+\{[A-Za-z0-9_]+\}$ ]]; then
      echo "flag-watch: malformed flag in $FLAG_FILE, ignored" >&2
      applied="$value"
      continue
    fi
    # TCP only answers once initdb has finished (the temporary init server skips networking).
    mysqladmin ping -h 127.0.0.1 -uroot -p"$MYSQL_ROOT_PASSWORD" --silent >/dev/null 2>&1 || continue
    if mysql -h 127.0.0.1 -uroot -p"$MYSQL_ROOT_PASSWORD" library >/dev/null 2>&1 <<SQL
DELETE FROM service_notes WHERE kind = 'flag';
INSERT INTO service_notes (kind, note) VALUES ('flag', '${value}');
SQL
    then
      applied="$value"
      echo "flag-watch: applied flag from $FLAG_FILE"
    fi
  done
}

watch_flag &
exec docker-entrypoint.sh "$@"
