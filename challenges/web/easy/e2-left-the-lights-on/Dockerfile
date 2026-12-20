# syntax=docker/dockerfile:1
# E2 "Left the Lights On" — exposed .git recon (OWASP A02:2025).
# The PHP built-in server serves the static landing AND the leaked .git directory.
# A hidden /panel authenticates with credentials that were "removed" from source in a later
# commit but survive in git history — the intended path requires dumping .git and reading history.

# Single source of truth for the panel credentials (baked into git history AND the live app).
ARG PANEL_USER=deploy
ARG PANEL_PASS=Sv3toch!deploy_2025

# --- stage 1: fabricate the leaked repository with a credential-bearing deleted commit ---
FROM alpine:3.23@sha256:469c9ea410b9215eaee7976ba6c0639039b444be8e5d638f7abbada189971eb2 AS gitbuild
ARG PANEL_USER
ARG PANEL_PASS
RUN apk add --no-cache git
COPY public /ctx/public
COPY build/make_git.sh /make_git.sh
RUN PANEL_USER="$PANEL_USER" PANEL_PASS="$PANEL_PASS" CTX=/ctx sh /make_git.sh

# --- stage 2: runtime ---
FROM php:8.3-cli-alpine@sha256:095f158fc431039d18a07c8fd960878c46ade23d482d9b33a9d7724d4b41f9dc AS runtime
RUN apk upgrade --no-cache
ARG PANEL_USER
ARG PANEL_PASS
ENV PANEL_USER=$PANEL_USER \
    PANEL_PASS=$PANEL_PASS \
    PHP_CLI_SERVER_WORKERS=6
WORKDIR /app
COPY app/ /app/
COPY public/ /app/public/
# bake the leaked repository into the docroot (the misconfiguration)
COPY --from=gitbuild /repo/.git /app/public/.git
# /run is a volume the platform drops /run/cyberflag.env into; the app user owns it so the CMD
# can clear a stale file at boot (see app/lib/panel.php).
RUN addgroup -S app && adduser -S -G app app && chown -R app:app /app && chown app /run
USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD wget -qO- http://127.0.0.1:3000/ >/dev/null 2>&1 || exit 1
CMD ["sh", "-c", "rm -f /run/cyberflag.env; exec php -S 0.0.0.0:3000 -t /app/public /app/router.php"]
