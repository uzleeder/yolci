#!/bin/sh
set -eu
# Apply migrations before serving. With several replicas, migrate once per release instead
# (YOLCI_SKIP_MIGRATIONS=1).
if [ "${YOLCI_SKIP_MIGRATIONS:-0}" != "1" ]; then
  alembic upgrade head
fi
exec uvicorn app.main:app --host 0.0.0.0 --port 8000 \
  --workers "${WEB_CONCURRENCY:-2}" \
  --proxy-headers --forwarded-allow-ips "${FORWARDED_ALLOW_IPS:-127.0.0.1}" \
  --no-server-header --no-access-log
