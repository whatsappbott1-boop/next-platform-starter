#!/usr/bin/env bash
# Creates .env with strong random secrets. Refuses to touch an existing one.
. "$(dirname "$0")/lib.sh"
[ -e .env ] && die ".env already exists; not overwriting it."
umask 077
cp .env.example .env
for v in PSE_DB_OWNER_PASSWORD PSE_DB_APP_PASSWORD PSE_REDIS_PASSWORD PSE_JWT_SECRET; do set_env "$v" "$(openssl rand -hex 32)"; done
mkdir -p secrets
say "Created .env. Now set PSE_DOMAIN, PSE_ACME_EMAIL and PSE_MODE."
