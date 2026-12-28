#!/bin/sh
# Runs once, when the data volume is created. The API's role can read and write rows but never change the schema.
set -eu
psql -v ON_ERROR_STOP=1 -U "$POSTGRES_USER" -d "$POSTGRES_DB" -v pw="$PSE_DB_APP_PASSWORD" <<'SQL'
create role pse_app login password :'pw' nosuperuser nocreatedb nocreaterole;
revoke all on database pse from public;
grant connect on database pse to pse_app;
revoke create on schema public from public;
grant usage on schema public to pse_app;
alter default privileges for role pse_owner in schema public grant select, insert, update, delete on tables to pse_app;
alter default privileges for role pse_owner in schema public grant usage, select on sequences to pse_app;
SQL
