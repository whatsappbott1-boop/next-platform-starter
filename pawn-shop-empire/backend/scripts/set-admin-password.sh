#!/usr/bin/env bash
# Prompts for the dashboard password and stores only its argon2 hash.
. "$(dirname "$0")/lib.sh"
[ -e .env ] || die "Run scripts/init-env.sh first."
read -rsp "New admin password (12+ characters): " pw; echo
[ "${#pw}" -ge 12 ] || die "Too short."
hash=$(printf %s "$pw" | docker compose run --rm -T --no-deps --entrypoint python api -c 'import sys; from argon2 import PasswordHasher; print(PasswordHasher().hash(sys.stdin.read()))')
set_env PSE_ADMIN_PASSWORD_HASH "$hash"
say "Saved. Apply it with: scripts/deploy.sh --yes"
