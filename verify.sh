#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# NeoMail Verification Script
# ═══════════════════════════════════════════════════════════════

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}" 2>/dev/null || echo ".")" && pwd)"
PASS=0 FAIL=0

if [[ -t 1 ]]; then
  R=$'\033[0m'  B=$'\033[1m'  GRN=$'\033[0;32m'  RED=$'\033[0;31m'
else
  R="" B="" GRN="" RED=""
fi

check() {
  local label="$1" file="$2"
  printf "  %-50s " "$label"
  if [[ -e "${SCRIPT_DIR}/${file}" ]]; then
    printf "${GRN}✓${R}\n"
    PASS=$((PASS + 1))
  else
    printf "${RED}✗${R}\n"
    FAIL=$((FAIL + 1))
  fi
}

main() {
  echo ""
  echo "  NeoMail Verification"
  echo ""
  
  check "package.json" "package.json"
  check ".env" ".env"
  check "server/index.js" "server/index.js"
  check "public/index.html" "public/index.html"
  check "public/js/views/dashboard.js" "public/js/views/dashboard.js"
  check "public/js/icons.js" "public/js/icons.js"
  check "start.sh" "start.sh"
  check "verify.sh" "verify.sh"
  check "README.md" "README.md"
  
  echo ""
  printf "  Results: ${GRN}%d passed${R}" "$PASS"
  if [[ $FAIL -gt 0 ]]; then
    printf " ${RED}%d failed${R}" "$FAIL"
  fi
  echo ""
  echo ""
  
  if [[ $FAIL -eq 0 ]]; then
    echo "  ✓ Alle Checks erfolgreich!"
    return 0
  else
    return 1
  fi
}

main "$@"
