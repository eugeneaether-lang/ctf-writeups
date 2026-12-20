# syntax=docker/dockerfile:1
# I3 "White Rabbit: Borrowed Time" — FastAPI + WebSocket, single-process in-memory state (insane).
#
# This is a web-LOGIC task (no RCE). The flag is NOT seeded into a file or the webroot: it is read
# from $FLAG (or a rotated /run/cyberflag.env) only at the moment the server records a win, and is
# sent over the WebSocket to the winning session alone. FLAG therefore legitimately stays in the
# environment — the only way to see it is to actually beat the two-bug chain.
#
# One uvicorn worker on purpose: the two clocks, the queue and the background executor share one
# in-memory state. The container is launched per team, so there is no shared DB to serialize (which
# the brief notes would only mask the edit-vs-execute race anyway).
FROM python:3.12-slim-bookworm@sha256:44cf1793efa7c7a476bb0f2cff81443f4a072c90c1cb127e2924933daa3e8c64 AS runtime

ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1

WORKDIR /app

COPY app/requirements.txt ./
RUN pip install --no-cache-dir -r requirements.txt \
 && python -m pip uninstall -y pip

COPY app/ /app/

# Non-root. /run is a volume the platform drops /run/cyberflag.env into; the app clears a stale
# copy at boot and reads the live file per win.
RUN useradd -r -u 10001 -g users app \
 && chown app /run

USER app
EXPOSE 3000
HEALTHCHECK --interval=30s --timeout=3s --retries=5 \
  CMD python -c "import urllib.request,sys; sys.exit(0 if urllib.request.urlopen('http://127.0.0.1:3000/healthz',timeout=2).read()==b'ok' else 1)"

CMD ["uvicorn", "server:app", "--host", "0.0.0.0", "--port", "3000", "--workers", "1"]
