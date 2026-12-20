# syntax=docker/dockerfile:1
# E3 "Not My Account" — Node + Express.
# Not an RCE task: the flag is an invoice field gated only by a (deliberately) missing
# ownership check, so FLAG-in-env is fine — the exploit never touches the environment.
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

ENV NODE_ENV=production \
    PORT=8080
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
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||8080)+'/healthz',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "src/server.js"]
