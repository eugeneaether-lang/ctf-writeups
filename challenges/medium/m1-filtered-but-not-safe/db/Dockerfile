# syntax=docker/dockerfile:1
# Build gosu 1.20 with the patched Go standard library and x/sys.
FROM golang:1.26-alpine@sha256:4d2cf55d41880773be5cf6ad35fbdd53d3555d44e476a7892594482eac973bbe AS helper
WORKDIR /build
RUN go mod init local/gosu-build \
 && go get github.com/tianon/gosu@v0.0.0-20261025094355-29b939aa5bd4 golang.org/x/sys@v0.51.0 \
 && CGO_ENABLED=0 go build -o /go/bin/gosu github.com/tianon/gosu

FROM mysql:8.4@sha256:2eefa37102820b382a2655dd5f0d3c237dc9e7101881cf8606f0552b134676ac
COPY --from=helper /go/bin/gosu /usr/local/bin/gosu

# The task uses the mysql client and server. mysql-shell bundles a separate Python runtime.
RUN rpm -e mysql-shell
