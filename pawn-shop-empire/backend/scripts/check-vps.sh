#!/usr/bin/env bash
# Read-only look at the machine before the first deployment. Changes nothing.
. "$(dirname "$0")/lib.sh"
problems=0
bad() { printf '  ✗ %s\n' "$*"; problems=$((problems + 1)); }
ok() { printf '  ✓ %s\n' "$*"; }

say "Tools"
command -v docker >/dev/null && ok "$(docker --version)" || bad "docker is missing"
docker compose version >/dev/null 2>&1 && ok "$(docker compose version)" || bad "docker compose v2 is missing"
docker info >/dev/null 2>&1 && ok "docker daemon reachable" || bad "cannot talk to the docker daemon"
for t in openssl python3 curl; do command -v $t >/dev/null && ok "$t" || bad "$t is missing"; done

say "Resources"
mem=$(awk '/MemTotal/ {print int($2/1024)}' /proc/meminfo); [ "$mem" -ge 1800 ] && ok "${mem} MB memory" || bad "${mem} MB memory; 2 GB recommended"
disk=$(df -Pm . | awk 'NR==2 {print $4}'); [ "$disk" -ge 10000 ] && ok "${disk} MB free disk" || bad "${disk} MB free disk; 10 GB recommended"

say "Configuration"
if [ -e .env ]; then
  mode=$(env_value PSE_MODE); ok ".env found, mode: $mode"
  [ "$(stat -c %a .env)" = 600 ] && ok ".env is private" || bad ".env should be chmod 600"
  for v in PSE_DB_OWNER_PASSWORD PSE_DB_APP_PASSWORD PSE_REDIS_PASSWORD PSE_JWT_SECRET; do [ -n "$(env_value $v)" ] || bad "$v is empty"; done
  if [ "$mode" = edge ]; then [ "$(env_value PSE_DOMAIN)" != api.example.com ] || bad "PSE_DOMAIN is still the example"; ports="${PSE_HTTP_PORT:-80} ${PSE_HTTPS_PORT:-443}"; else ports=$(env_value PSE_LOCAL_PORT); fi
else
  bad ".env is missing (scripts/init-env.sh)"; ports="80 443"
fi

say "Ports and existing services"
ours=$(docker ps --filter label=com.docker.compose.project=pawn-shop-empire -q 2>/dev/null | wc -l)
for p in $ports; do
  if ss -Hltn "sport = :$p" 2>/dev/null | grep -q .; then
    [ "$ours" -gt 0 ] && ok "port $p is used by this stack" || bad "port $p is taken by another service: $(ss -Hltnp "sport = :$p" | grep -o 'users:.*' | head -1). Use PSE_MODE=host instead of stopping it."
  else ok "port $p is free"; fi
done
docker volume inspect pawn-shop-empire_pgdata >/dev/null 2>&1 && ok "an existing game database will be kept and migrated" || ok "no game database yet"

[ "$problems" = 0 ] && say "Ready." || die "$problems problem(s) found."
