#!/usr/bin/env bash
# Exit code 1 and one line per problem. Cron with MAILTO, or point PSE_ALERT_COMMAND at anything that reads stdin.
. "$(dirname "$0")/lib.sh"
out=""
note() { out+="$*"$'\n'; }
port=$(env_value PSE_LOCAL_PORT)
curl -fsS -m 5 "http://127.0.0.1:${port:-8090}/readyz" >/dev/null || note "API is not ready"
for c in $(docker compose ps -aq); do
  read -r name state health < <(docker inspect -f '{{.Name}} {{.State.Status}} {{if .State.Health}}{{.State.Health.Status}}{{else}}-{{end}}' "$c")
  case "$name" in *migrate*) continue;; esac
  [ "$state" = running ] && [ "$health" != unhealthy ] || note "$name is $state/$health"
done
used=$(df -P . | awk 'NR==2 {print int($5)}'); [ "$used" -lt 85 ] || note "disk is ${used}% full"
dir=$(env_value PSE_BACKUP_DIR); [ -n "$(find "${dir:-./backups}" -name 'pse-*.dump' -mmin -1600 2>/dev/null | head -1)" ] || note "no backup in the last 26 hours"
errors=$(docker compose logs --since 15m --no-log-prefix api 2>/dev/null | grep -c '"status": 5' || true); [ "$errors" -lt 10 ] || note "$errors server errors in 15 minutes"
[ -z "$out" ] && exit 0
printf %s "$out"
[ -z "${PSE_ALERT_COMMAND:-}" ] || printf %s "$out" | sh -c "$PSE_ALERT_COMMAND"
exit 1
