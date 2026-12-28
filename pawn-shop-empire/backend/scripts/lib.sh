# Shared by the other scripts.
set -euo pipefail
cd "$(dirname "${BASH_SOURCE[0]}")/.."
say() { printf '\033[1m%s\033[0m\n' "$*"; }
die() { printf '\033[31m%s\033[0m\n' "$*" >&2; exit 1; }
env_value() { sed -n "s/^$1=//p" .env | tail -1 | sed "s/^'\(.*\)'$/\1/"; }
set_env() { # name value: literal replacement, single-quoted so compose does not expand $
  python3 - "$1" "$2" <<'PY'
import re, sys
name, value = sys.argv[1:]
lines = open(".env").read().splitlines()
lines = [f"{name}='{value}'" if re.match(rf"{name}=", l) else l for l in lines]
open(".env", "w").write("\n".join(lines) + "\n")
PY
}
compose() {
  if [ "$(env_value PSE_MODE)" = edge ]; then docker compose --profile edge "$@"; else docker compose "$@"; fi
}
