#!/bin/bash
# Host-side preparation for the PostgreSQL/Next.js-only implementations (run OUTSIDE the namespace, before the shutdown rig):
#   prepare_ts.sh <folder> <dbname>  -> fresh database, schema pushed with the implementation's own drizzle schema, production build.
SRC="${IMPL_ROOT:-/tmp/work/search}"; D="$SRC/$1"; DB="$2"; ADMIN=postgresql://postgres:postgres@127.0.0.1:5432
psql "$ADMIN/postgres" -qc "drop database if exists $DB" -c "create database $DB" || exit 1
cd "$D" || exit 1
[ -L node_modules ] && rm node_modules
[ -d node_modules ] || cp -al /tmp/uideps/node_modules node_modules
export DATABASE_URL="$ADMIN/$DB" NEXT_TELEMETRY_DISABLED=1
npx drizzle-kit push --dialect=postgresql --schema=./src/db/schema.ts --url="$DATABASE_URL" --force 2>&1 | tail -3
timeout 400 npx next build 2>&1 | tail -12
echo "PREP_EXIT=$? tables=$(psql "$ADMIN/$DB" -Atc "select count(*) from information_schema.tables where table_schema='public'")"
