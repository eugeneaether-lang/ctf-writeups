# syntax=docker/dockerfile:1
# Build gosu 1.20 with the patched Go standard library and x/sys.
FROM golang:1.26-alpine@sha256:4d2cf55d41880773be5cf6ad35fbdd53d3555d44e476a7892594482eac973bbe AS helper
WORKDIR /build
RUN go mod init local/gosu-build \
 && go get github.com/tianon/gosu@v0.0.0-20261025094355-29b939aa5bd4 golang.org/x/sys@v0.51.0 \
 && CGO_ENABLED=0 go build -o /go/bin/gosu github.com/tianon/gosu

FROM mongo:7.0@sha256:2e7d41a1f44c2298ee549ab9be485f1e09fc80864b39d55b2a738d7bd8651208
COPY --from=helper /go/bin/gosu /usr/local/bin/gosu

# Keep mongosh for the health check and the YAML parser used by the stock entrypoint.
# Backup and migration tools are unnecessary for this ephemeral database.
ADD --checksum=sha256:7f005cf0b8ee639b4557e0e321dc067c1f2aa0a442d096e03f2ab53353738794 https://registry.npmjs.org/js-yaml/-/js-yaml-3.15.2.tgz /tmp/js-yaml.tgz
RUN apt-get purge -y mongodb-database-tools mongodb-org-tools \
 && tar -xzf /tmp/js-yaml.tgz -C /opt/js-yaml --strip-components=1 package/dist/js-yaml.js package/package.json \
 && rm /tmp/js-yaml.tgz
