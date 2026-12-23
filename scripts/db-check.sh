#!/usr/bin/env bash
# Rebuilds a scratch local Postgres database from the migrations, seed and menu, then runs the SQL rule tests.
# Needs a local Postgres (psql, createdb). Never points at Supabase.
set -euo pipefail
cd "$(dirname "$0")/.."
DB="${CHECK_DB:-c8_check}"
dropdb --if-exists "$DB" >/dev/null
createdb "$DB"
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/local-stubs.sql 2>/dev/null
for f in supabase/migrations/*.sql; do psql -q -v ON_ERROR_STOP=1 -d "$DB" -f "$f"; done
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/seed.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/menu.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/sample-stock.sql
[ -f supabase/demo-floor.sql ] && psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/demo-floor.sql
psql -q -v ON_ERROR_STOP=1 -d "$DB" -f supabase/tests/flows.sql 2>&1 | grep -E 'ok  |FAILED|ERROR' | sed 's/^.*NOTICE:  //'
echo "All SQL checks passed."
