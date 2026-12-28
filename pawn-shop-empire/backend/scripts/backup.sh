#!/usr/bin/env bash
# Verified, rotated database dump. Cron: 17 3 * * * /opt/pawn-shop-empire/backend/scripts/backup.sh
. "$(dirname "$0")/lib.sh"
umask 077
dir=$(env_value PSE_BACKUP_DIR); dir=${dir:-./backups}; keep=$(env_value PSE_BACKUP_KEEP_DAYS); remote=$(env_value PSE_BACKUP_REMOTE)
mkdir -p "$dir"
file="$dir/pse-$(date -u +%Y%m%d-%H%M%S).dump"
docker compose exec -T postgres pg_dump -U pse_owner -d pse -Fc > "$file.part"
# A dump that cannot be listed is not a backup.
docker compose exec -T postgres pg_restore --list < "$file.part" | grep -q 'TABLE DATA public users' || { rm -f "$file.part"; die "Backup verification failed"; }
mv "$file.part" "$file"
# Retention for raw analytics runs here too, so one cron job covers both.
days=$(env_value PSE_ANALYTICS_RETENTION_DAYS)
docker compose exec -T postgres psql -qU pse_owner -d pse -c "delete from analytics_events where occurred_at < now() - interval '${days:-400} days'; delete from refresh_tokens where expires_at < now() or used_at < now() - interval '30 days'"
find "$dir" -maxdepth 1 -name 'pse-*.dump' -mtime +"${keep:-14}" -delete
if [ -n "$remote" ]; then
  if command -v rclone >/dev/null; then rclone copy "$file" "$remote"; else rsync -a "$file" "$remote"; fi
fi
say "Backup: $file ($(du -h "$file" | cut -f1))"
