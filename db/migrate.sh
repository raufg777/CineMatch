#!/bin/sh
set -eu
export LC_ALL=C

migration_dir=/cinematch/db/migrations
plan=$(mktemp)
trap 'rm -f "$plan"' EXIT

cat > "$plan" <<'SQL'
SELECT pg_advisory_xact_lock(617016, 1);

CREATE TABLE IF NOT EXISTS public.schema_migrations (
    filename text PRIMARY KEY,
    applied_at timestamptz NOT NULL DEFAULT now()
);
SQL

for migration in "$migration_dir"/*.sql; do
    filename=${migration##*/}
    if [ ! -f "$migration" ] || ! printf '%s\n' "$filename" | grep -Eq '^[0-9]{3}_[a-z0-9_]+\.sql$'; then
        printf 'Invalid or missing migration: %s\n' "$migration" >&2
        exit 1
    fi

    printf '\\set migration_file %s\n' "$filename" >> "$plan"
    cat >> "$plan" <<'SQL'
SELECT EXISTS (
    SELECT FROM public.schema_migrations WHERE filename = :'migration_file'
) AS migration_applied \gset
\if :migration_applied
    \echo Already applied: :migration_file
\else
    \echo Applying: :migration_file
SQL
    printf '\\i %s\n' "$migration" >> "$plan"
    cat >> "$plan" <<'SQL'
    INSERT INTO public.schema_migrations (filename) VALUES (:'migration_file');
\endif
SQL
done

PGPASSWORD="$POSTGRES_PASSWORD" psql -X --host=db --username="$POSTGRES_USER" \
    --dbname="$POSTGRES_DB" --set=ON_ERROR_STOP=1 --single-transaction --file="$plan"
