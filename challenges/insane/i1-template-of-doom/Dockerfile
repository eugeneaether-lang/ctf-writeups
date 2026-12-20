# syntax=docker/dockerfile:1
# I1 "Вѣстникъ" serves the newsletter editor and print shop.
FROM python:3.12-alpine@sha256:3ed2b2d6f92e4b4fce1ae0ea0e6759f05799626387ec288962e947565ab7d3dc

# su-exec: the root entrypoint seeds the flag, then drops to `app` to run the web server.
RUN apk upgrade --no-cache && apk add --no-cache su-exec

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1
WORKDIR /app

COPY app/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
 && python -m pip uninstall -y pip

COPY app/ /app/
COPY entrypoint.sh flag-watch.sh /usr/local/bin/

RUN addgroup -S app && adduser -S -G app app \
 && chmod 0755 /usr/local/bin/entrypoint.sh /usr/local/bin/flag-watch.sh

EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=3s --retries=5 \
  CMD wget -qO- http://127.0.0.1:8080/healthz >/dev/null 2>&1 || exit 1

ENTRYPOINT ["/usr/local/bin/entrypoint.sh"]
CMD ["gunicorn", "-b", "0.0.0.0:8080", "-w", "2", "--timeout", "30", "app:app"]
