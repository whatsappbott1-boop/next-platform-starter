#!/usr/bin/env bash
# Build, back up, migrate, start, verify. Only touches the "pawn-shop-empire" compose project.
. "$(dirname "$0")/lib.sh"
scripts/check-vps.sh
if [ "${1:-}" != --yes ]; then
  say "Nothing has been changed. Review the report above, then run: scripts/deploy.sh --yes"
  exit 0
fi
say "Building"
compose build migrate
if [ -n "$(docker compose ps -q postgres 2>/dev/null)" ]; then say "Backing up before migrating"; scripts/backup.sh; fi
[ "$(env_value PSE_MODE)" = edge ] && scripts/init-tls.sh "${PSE_TLS_FLAG:-}"
# The API runs as uid 10001 and must be able to read the store credentials; nobody else should.
docker run --rm -v "$PWD/secrets:/s" alpine sh -c 'chown -R 10001 /s && chmod -R u=rwX,go= /s'
say "Starting"
compose up -d --remove-orphans --wait || { compose logs --tail 60 migrate api; die "Deployment failed. The previous database is in $(env_value PSE_BACKUP_DIR); see DEPLOYMENT.md, Rollback."; }
port=$(env_value PSE_LOCAL_PORT)
curl -fsS "http://127.0.0.1:${port:-8090}/readyz" && echo
docker compose exec -T api python -c "from app.settings import get_settings as g; import os; s=g(); missing=[f for f in (s.google_service_account_file, s.apple_private_key_file, s.apple_root_cert_file) if f and not os.access(f, os.R_OK)]; raise SystemExit(f'configured but unreadable: {missing}' if missing else 0)" || die "Fix the store credential paths in .env"
for v in PSE_OPERATOR_NAME PSE_OPERATOR_ADDRESS PSE_OPERATOR_COUNTRY PSE_CONTACT_EMAIL; do [ -n "$(env_value $v)" ] || say "$v is empty: the privacy policy and terms stay offline until it is set."; done
say "Deployed."
