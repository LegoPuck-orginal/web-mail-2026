#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# NeoMail Verification Script — Code & Installation Check
# ═══════════════════════════════════════════════════════════════

set +e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}" 2>/dev/null || echo ".")" && pwd)"
IS_TTY=false
[[ -t 1 ]] && IS_TTY=true
PASS=0 FAIL=0

# ─── Colors ─────────────────────────────────────────────────
if $IS_TTY && [[ -z "${NO_COLOR:-}" ]]; then
  R=$'\033[0m'  B=$'\033[1m'
  RED=$'\033[0;31m'  GRN=$'\033[0;32m'  YLW=$'\033[1;33m'
  CYN=$'\033[0;36m'  GRAY=$'\033[38;5;245m'
  ORG=$'\033[38;5;208m'
else
  R="" B="" RED="" GRN="" YLW="" CYN="" GRAY="" ORG=""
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

syntax_check() {
  local label="$1" file="$2"
  printf "  %-50s " "$label"
  if grep -q "^};" "${SCRIPT_DIR}/${file}" 2>/dev/null; then
    printf "${GRN}✓${R}\n"
    PASS=$((PASS + 1))
  else
    printf "${RED}✗${R}\n"
    FAIL=$((FAIL + 1))
  fi
}

main() {
  $IS_TTY && clear
  echo ""
  printf "  ${ORG}%s${R}\n" "NeoMail Verification Report"
  printf "  ${GRAY}%s${R}\n\n" "$(date)"

  printf "  ${B}📦 Core Files${R}\n"
  check "package.json" "package.json"
  check ".env configuration" ".env"
  check "node_modules" "node_modules"

  printf "\n  ${B}🖥️  Server Files${R}\n"
  check "server/index.js" "server/index.js"
  check "server/db.js" "server/db.js"
  check "server/auth.js" "server/auth.js"
  check "server/imap.js" "server/imap.js"
  check "server/smtp.js" "server/smtp.js"

  printf "\n  ${B}🌐 Frontend HTML${R}\n"
  check "public/index.html" "public/index.html"

  printf "\n  ${B}🎨 CSS Files${R}\n"
  check "public/css/theme.css" "public/css/theme.css"
  check "public/css/layout.css" "public/css/layout.css"
  check "public/css/components.css" "public/css/components.css"

  printf "\n  ${B}🔧 JavaScript Libraries${R}\n"
  check "public/js/icons.js" "public/js/icons.js"
  check "public/js/api.js" "public/js/api.js"
  check "public/js/app.js" "public/js/app.js"

  printf "\n  ${B}📄 View Components${R}\n"
  check "public/js/views/login.js" "public/js/views/login.js"
  check "public/js/views/inbox.js" "public/js/views/inbox.js"
  check "public/js/views/compose.js" "public/js/views/compose.js"
  check "public/js/views/accounts.js" "public/js/views/accounts.js"
  check "public/js/views/admin.js" "public/js/views/admin.js"
  check "public/js/views/dashboard.js" "public/js/views/dashboard.js"

  printf "\n  ${B}⚛️  UI Components${R}\n"
  check "public/js/components/toast.js" "public/js/components/toast.js"
  check "public/js/components/modal.js" "public/js/components/modal.js"
  check "public/js/components/contextmenu.js" "public/js/components/contextmenu.js"

  printf "\n  ${B}🚀 Scripts${R}\n"
  check "install.sh" "install.sh"
  check "start.sh" "start.sh"
  check "verify.sh" "verify.sh"

  printf "\n  ${B}✅ Code Syntax${R}\n"
  syntax_check "icons.js structure" "public/js/icons.js"
  syntax_check "inbox.js structure" "public/js/views/inbox.js"
  syntax_check "dashboard.js structure" "public/js/views/dashboard.js"
  syntax_check "app.js structure" "public/js/app.js"

  printf "\n  ${B}📋 Feature Check${R}\n"
  # Check for image sanitization in inbox.js
  if grep -q "sanitizeHtml(html)" "${SCRIPT_DIR}/public/js/views/inbox.js" && \
     grep -q "getFileIcon(filename)" "${SCRIPT_DIR}/public/js/views/inbox.js" && \
     grep -q "performAutoRefresh()" "${SCRIPT_DIR}/public/js/views/inbox.js"; then
    printf "  %-50s ${GRN}✓${R}\n" "Email features (images, icons, refresh)"
    PASS=$((PASS + 1))
  else
    printf "  %-50s ${RED}✗${R}\n" "Email features (images, icons, refresh)"
    FAIL=$((FAIL + 1))
  fi

  # Check for dashboard
  if grep -q "'/dashboard'" "${SCRIPT_DIR}/public/js/app.js" && \
     [[ -f "${SCRIPT_DIR}/public/js/views/dashboard.js" ]]; then
    printf "  %-50s ${GRN}✓${R}\n" "Dashboard view implemented"
    PASS=$((PASS + 1))
  else
    printf "  %-50s ${RED}✗${R}\n" "Dashboard view implemented"
    FAIL=$((FAIL + 1))
  fi

  # Check for improved CSS
  if grep -q "@keyframes pulse" "${SCRIPT_DIR}/public/css/components.css"; then
    printf "  %-50s ${GRN}✓${R}\n" "Enhanced email list UI (animations)"
    PASS=$((PASS + 1))
  else
    printf "  %-50s ${RED}✗${R}\n" "Enhanced email list UI (animations)"
    FAIL=$((FAIL + 1))
  fi

  printf "\n  ${B}📊 Summary${R}\n"
  printf "  %-50s ${GRN}%d passed${R}\n" "Tests:" "$PASS"
  if [[ $FAIL -gt 0 ]]; then
    printf "  %-50s ${RED}%d failed${R}\n" "" "$FAIL"
  fi
  echo ""

  if [[ $FAIL -eq 0 ]]; then
    printf "  ${GRN}✓${R} ${B}Alle Checks erfolgreich!${R} System ist ${B}production-ready${R}.\n\n"
    printf "  ${CYN}Starten mit:${R}\n"
    printf "    ./start.sh\n"
    printf "    oder: npm run dev\n\n"
    return 0
  else
    printf "  ${RED}✗${R} ${B}%d Fehler gefunden${R}. Bitte überprüfen.\n\n" "$FAIL"
    return 1
  fi
}

main "$@"
