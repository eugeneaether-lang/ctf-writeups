# syntax=docker/dockerfile:1
# M1 "Filtered but Not Safe" — PHP built-in server + MySQL (sidecar).
# Not an RCE task: the injection runs as a SELECT-only DB user (no FILE priv → no INTO OUTFILE
# shell), the flag lives in a DB row, and the app never puts the flag in its own environment.
FROM php:8.3-cli-alpine@sha256:095f158fc431039d18a07c8fd960878c46ade23d482d9b33a9d7724d4b41f9dc
RUN apk upgrade --no-cache

# mysqli (over mysqlnd — no extra system libs needed)
RUN docker-php-ext-install mysqli >/dev/null

ENV PHP_CLI_SERVER_WORKERS=6 \
    DB_HOST=db \
    DB_USER=webapp \
    DB_PASS=webapp_ro_pw \
    DB_NAME=library
WORKDIR /app

COPY app/ /app/
COPY public/ /app/public/

RUN addgroup -S app && adduser -S -G app app && chown -R app:app /app
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1:3000/healthz >/dev/null 2>&1 || exit 1
CMD ["php", "-S", "0.0.0.0:3000", "-t", "/app/public", "/app/router.php"]
