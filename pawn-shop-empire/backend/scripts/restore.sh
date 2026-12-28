#!/usr/bin/env bash
# Replaces the live database with a backup. Takes a safety dump first and asks for confirmation.
. "$(dirname "$0")/lib.sh"
file=${1:-}; [ -f "$file" ] || die "Usage: scripts/restore.sh <file.dump>"
if [ "${PSE_CONFIRM:-}" != restore ]; then
  read -rp "This replaces every player's current progress with $file. Type 'restore' to continue: " answer
  [ "$answer" = restore ] || die "Cancelled."
fi
scripts/backup.sh
docker compose stop api
docker compose exec -T postgres pg_restore -U pse_owner -d pse --clean --if-exists --single-transaction --exit-on-error < "$file"
docker compose start api
say "Restored $file."
