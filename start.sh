#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# NeoMail Server Starter — Pretty & Animated
# ═══════════════════════════════════════════════════════════════

set +e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}" 2>/dev/null || echo ".")" && pwd)"
IS_TTY=false
[[ -t 1 ]] && IS_TTY=true

if $IS_TTY && [[ -z "${NO_COLOR:-}" ]]; then
  R=$'\033[0m'  B=$'\033[1m'
  RED=$'\033[0;31m'  GRN=$'\033[0;32m'
  CYN=$'\033[0;36m'  GRAY=$'\033[38;5;245m'  ORG=$'\033[38;5;208m'
else
  R="" B="" RED="" GRN="" CYN="" GRAY="" ORG=""
fi

check_requirements() {
  echo ""
  printf "  ${ORG}▸${R} ${B}Voraussetzungen prüfen...${R}\n"
  echo ""

  if [[ ! -f "${SCRIPT_DIR}/.env" ]]; then
    printf "  ${RED}✗${R} .env nicht gefunden\n"
    exit 1
  fi
  printf "  ${GRN}✓${R} .env Konfiguration vorhanden\n"

  if [[ ! -d "${SCRIPT_DIR}/node_modules" ]]; then
    printf "  ${GRAY}npm install ausführen...${R}\n"
    cd "$SCRIPT_DIR"
    npm install --loglevel=error || exit 1
    printf "  ${GRN}✓${R} Dependencies installiert\n"
  else
    printf "  ${GRN}✓${R} Dependencies vorhanden\n"
  fi

  if ! command -v node &>/dev/null; then
    printf "  ${RED}✗${R} Node.js nicht gefunden\n\n"
    exit 1
  fi
  local node_ver
  node_ver=$(node --version 2>/dev/null | tr -d 'v')
  printf "  ${GRN}✓${R} Node.js v${node_ver}\n"

  echo ""
}

show_banner() {
  if $IS_TTY; then clear 2>/dev/null; fi
  echo ""
  printf "  ${ORG}🦅  NeoMail — Web Mail Client${R}\n"
  echo ""
}

start_server() {
  printf "  ${ORG}▸${R} ${B}Server wird gestartet...${R}\n"
  printf "  ${GRAY}Beende mit: Ctrl+C${R}\n\n"

  cd "$SCRIPT_DIR"
  npm run dev
}

main() {
  show_banner
  check_requirements
  start_server
}

main "$@"
