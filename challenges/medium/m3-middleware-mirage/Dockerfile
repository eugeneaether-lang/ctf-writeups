# syntax=docker/dockerfile:1
# M3 "Middleware Mirage" — Next.js (App Router), standalone output.
# CVE-2025-29927: next@15.2.2 is intentionally vulnerable (fixed in 15.2.3).
# Keep this exact pin in package.json and package-lock.json: it is the intended solve.
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS builder
ENV NEXT_TELEMETRY_DISABLED=1
WORKDIR /app
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
# Random per-build session-signing secret. It is inlined into the Edge middleware bundle at
# build time and loaded by the Node server from .env.production at runtime, so both runtimes
# share it. It is NOT the flag and never leaves the container; it only stops players from
# forging an admin cookie (which would be an unintended path around the CVE).
RUN node -e "require('fs').writeFileSync('.env.production','SESSION_SECRET='+require('crypto').randomBytes(32).toString('hex')+'\n')"
RUN npm run build

FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8 AS runtime
ENV NODE_ENV=production \
    NEXT_TELEMETRY_DISABLED=1 \
    PORT=3000 \
    HOSTNAME=0.0.0.0
WORKDIR /app
COPY --from=builder /app/.next/standalone ./
COPY --from=builder /app/.next/static ./.next/static
COPY --from=builder /app/public ./public
COPY --from=builder /app/.env.production ./.env.production
# /run is a volume the platform drops /run/cyberflag.env into; the app user must own it to clear
# a stale file at boot (see lib/flag.js).
RUN chown node /run \
 && rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
USER node
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=5 --start-period=20s \
  CMD node -e "require('http').get('http://127.0.0.1:'+(process.env.PORT||3000)+'/login',r=>process.exit(r.statusCode<500?0:1)).on('error',()=>process.exit(1))"
CMD ["sh", "-c", "rm -f /run/cyberflag.env; exec node server.js"]
