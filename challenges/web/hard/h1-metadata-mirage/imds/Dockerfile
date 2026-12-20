# syntax=docker/dockerfile:1
# H1 "Metadata Mirage" — mock cloud metadata service (IMDSv1). No npm deps; stdlib http only.
# Binds port 80 on its private Docker network; non-root, enabled by ip_unprivileged_port_start=0.
FROM node:24.24.0-bookworm-slim@sha256:115c0283a4266dd3efe6c0cd3841738842d8fd66fb8b4fd2eebbaee2ff7d27b8

RUN rm -rf /usr/local/lib/node_modules/npm /usr/local/bin/npm /usr/local/bin/npx
WORKDIR /srv
COPY imds.js ./

USER node
EXPOSE 80
HEALTHCHECK --interval=30s --timeout=3s --retries=3 \
  CMD node -e "require('http').get('http://127.0.0.1:80/latest/meta-data/',r=>process.exit(r.statusCode===200?0:1)).on('error',()=>process.exit(1))"
CMD ["node", "imds.js"]
