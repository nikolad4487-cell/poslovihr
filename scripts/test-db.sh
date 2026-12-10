#!/usr/bin/env bash
set -euo pipefail
cd "$(dirname "$0")/.."
# Disposable PostgreSQL, no published ports, no external database credentials.
image='postgres:17-alpine@sha256:69bacad2d537e24ac7f3e54cf875c3f0c2e8a985a40db3f63d27ab777748cd67'
container=$(docker run --rm -d --network none -e POSTGRES_HOST_AUTH_METHOD=trust "$image")
trap 'docker rm -f "$container" >/dev/null' EXIT
ready=false
for ((i=0;i<60;i++)); do
  if docker exec "$container" sh -c 'test "$(cat /proc/1/comm)" = postgres && pg_isready -U postgres'  >/dev/null 2>&1; then ready=true; break; fi
  sleep 1
done
if [[ "$ready" != true ]]; then echo 'PostgreSQL readiness timeout' >&2; exit 1; fi
for sql in supabase/tests/auth_stub.sql supabase/schema.sql supabase/migrations/*.sql supabase/tests/rls.sql; do
  echo "Running $sql"
  docker exec -i "$container" psql -X -U postgres -v ON_ERROR_STOP=1 < "$sql"
done
