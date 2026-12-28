#!/usr/bin/env bash
# Every variant of the Unity code against the real Unity assemblies. See README.md for UNITY_REF and GMA.
set -uo pipefail
cd "$(dirname "$0")"
: "${UNITY_REF:?}" "${GMA:?}"
bad=0
check() {
  local out; out=$(dotnet build -nologo -v q "$@" 2>&1); local code=$?
  local warn; warn=$(grep -E "PawnShopEmpire/.*warning CS" <<<"$out" | sort -u)
  if [ $code -eq 0 ] && [ -z "$warn" ]; then echo "ok    $*"; else echo "PROBLEM $*"; { grep -E "error" <<<"$out"; echo "$warn"; } | sort -u | head -20; bad=1; fi
}
check Game
check Game -p:Player=UNITY_ANDROID
check Game -p:Player=UNITY_IOS
check Game -p:Bare=1
check Editor
check PlayTests
exit $bad
