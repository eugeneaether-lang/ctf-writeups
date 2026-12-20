# syntax=docker/dockerfile:1
# M5 "Читальня" — PHP built-in server, Local File Inclusion (CWE-22).
#
# Not an RCE task: stream wrappers are rejected and the fixed /app/pages prefix keeps any
# php://filter / data:// payload off offset 0 (so no filter-chain RCE); the built-in server
# logs to stderr (no includable access log → no log poisoning); and the flag is seeded to a
# random on-disk path with FLAG scrubbed from the environment at boot (entrypoint.sh).
FROM php:8.3-cli-alpine@sha256:095f158fc431039d18a07c8fd960878c46ade23d482d9b33a9d7724d4b41f9dc
RUN apk upgrade --no-cache

ENV PHP_CLI_SERVER_WORKERS=4
WORKDIR /app

COPY src/ /app/
COPY entrypoint.sh flag-watch.sh /usr/local/bin/

# Non-root runtime user owns the app and the dirs the entrypoint fills at boot (config + key),
# and /run, so flag-watch.sh can delete the platform's /run/cyberflag.env drop file.
RUN addgroup -S app && adduser -S -G app app \
 && chmod 0755 /usr/local/bin/entrypoint.sh /usr/local/bin/flag-watch.sh \
 && mkdir -p /etc/chitalnya /var/lib/chitalnya/private \
 && chown -R app:app /app /etc/chitalnya /var/lib/chitalnya \
 && chown app /run

USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/healthz >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["php", "-S", "0.0.0.0:3000", "-t", "/app/public", "/app/router.php"]
