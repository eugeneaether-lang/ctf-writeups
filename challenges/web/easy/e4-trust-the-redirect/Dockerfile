# syntax=docker/dockerfile:1
# E4 "Trust the Redirect" — Node + Express.
# Not an RCE task: the flag is gated behind a console-audience SSO ticket, obtained via an
# open-redirect / allowlist-bypass. The exploit never touches the environment, so FLAG-in-env
# is fine.
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

ENV NODE_ENV=production \
    PORT=3000
WORKDIR /app

# exact-pinned deps in package.json → reproducible without a committed lockfile
COPY package.json package-lock.json ./
RUN npm ci --omit=dev && npm cache clean --force \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx

COPY src/ ./src/

# /run is a volume the platform drops /run/cyberflag.env into; the app user must own it to clear
# a stale file at boot (see the flag reader in src/).
RUN chown node /run
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3000)+'/healthz',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "src/server.js"]
