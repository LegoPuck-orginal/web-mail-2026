#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# NeoMail Server Starter — Pretty & Animated
# ═══════════════════════════════════════════════════════════════

set +e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}" 2>/dev/null || echo ".")" && pwd)"
IS_TTY=false
[[ -t 1 ]] && IS_TTY=true

# ─── Colors ─────────────────────────────────────────────────
if $IS_TTY && [[ -z "${NO_COLOR:-}" ]]; then
  R=$'\033[0m'  B=$'\033[1m'  DIM=$'\033[2m'
  RED=$'\033[0;31m'  GRN=$'\033[0;32m'  YLW=$'\033[1;33m'
  CYN=$'\033[0;36m'  WHT=$'\033[1;37m'  GRAY=$'\033[38;5;245m'
  ORG=$'\033[38;5;208m'  ORG2=$'\033[38;5;214m'  ORG3=$'\033[38;5;202m'
else
  R="" B="" DIM="" RED="" GRN="" YLW="" CYN="" WHT="" GRAY="" ORG="" ORG2="" ORG3=""
fi

# ─── Check Requirements ──────────────────────────────────────
check_requirements() {
  echo ""
  printf "  ${ORG}▸${R} ${B}Voraussetzungen prüfen...${R}\n"
  echo ""

  # Check .env
  if [[ ! -f "${SCRIPT_DIR}/.env" ]]; then
    printf "  ${RED}✗${R} .env nicht gefunden\n"
    printf "  ${GRAY}Bitte erst installieren: ./install.sh${R}\n\n"
    exit 1
  fi
  printf "  ${GRN}✓${R} .env Konfiguration vorhanden\n"

  # Check node_modules
  if [[ ! -d "${SCRIPT_DIR}/node_modules" ]]; then
    printf "  ${RED}✗${R} Dependencies nicht installiert\n"
    printf "  ${GRAY}npm install ausführen...${R}\n"
    cd "$SCRIPT_DIR"
    npm install --loglevel=error || {
      printf "  ${RED}✗${R} npm install fehlgeschlagen\n\n"
      exit 1
    }
    printf "  ${GRN}✓${R} Dependencies installiert\n"
  else
    printf "  ${GRN}✓${R} Dependencies vorhanden\n"
  fi

  # Check Node.js
  if ! command -v node &>/dev/null; then
    printf "  ${RED}✗${R} Node.js nicht gefunden\n\n"
    exit 1
  fi
  local node_ver
  node_ver=$(node --version 2>/dev/null | tr -d 'v')
  printf "  ${GRN}✓${R} Node.js v${node_ver}\n"

  echo ""
}

# ─── Show Banner ─────────────────────────────────────────────
show_banner() {
  if $IS_TTY; then clear 2>/dev/null; fi
  echo ""
  printf "  ${ORG2}╔═══════════════════════════════════════════════════════════╗${R}\n"
  printf "  ${ORG2}║${R}                                                           ${ORG2}║${R}\n"
  printf "  ${ORG2}║${R}     ${B}🦅  NeoMail — Modern Web Mail Client${R}              ${ORG2}║${R}\n"
  printf "  ${ORG2}║${R}                                                           ${ORG2}║${R}\n"
  printf "  ${ORG2}╚═══════════════════════════════════════════════════════════╝${R}\n"
  echo ""

  # Extract config from .env
  local port host base_url
  port=$(grep -E "^PORT=" "${SCRIPT_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "3000")
  host=$(grep -E "^HOST=" "${SCRIPT_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "0.0.0.0")
  base_url=$(grep -E "^BASE_URL=" "${SCRIPT_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "http://localhost:${port}")

  printf "  ${GRAY}┌─ Konfiguration ─────────────────────────────────────────┐${R}\n"
  printf "  ${GRAY}│${R} Port:          ${CYN}%-47s${GRAY}│${R}\n" "$port"
  printf "  ${GRAY}│${R} Host:          ${CYN}%-47s${GRAY}│${R}\n" "$host"
  printf "  ${GRAY}│${R} URL:           ${CYN}%-47s${GRAY}│${R}\n" "$base_url"
  printf "  ${GRAY}│${R} Arbeitsdir:    ${CYN}%-47s${GRAY}│${R}\n" "$SCRIPT_DIR"
  printf "  ${GRAY}└─────────────────────────────────────────────────────────────┘${R}\n"
  echo ""
}

# ─── Start Server ────────────────────────────────────────────
start_server() {
  printf "  ${ORG}▸${R} ${B}Server wird gestartet...${R}\n"
  printf "  ${GRAY}Beende mit: Ctrl+C${R}\n"
  echo ""
  echo ""

  # Show animated loading
  if $IS_TTY; then
    (
      local frames=("⣾" "⣽" "⣻" "⢿" "⡿" "⣟" "⣯" "⣷")
      local i=0
      while true; do
        printf "\r  ${ORG}%s${R} ${GRAY}Starte...${R}  " "${frames[$((i % 8))]}"
        sleep 0.1
        i=$((i + 1))
      done
    ) &
    local spinner_pid=$!
  fi

  cd "$SCRIPT_DIR"

  # Start npm dev with env
  npm run dev 2>&1 &
  local npm_pid=$!

  # Wait a bit and check if started successfully
  sleep 3

  if [[ -n "$spinner_pid" ]]; then
    kill "$spinner_pid" 2>/dev/null
    wait "$spinner_pid" 2>/dev/null
    printf "\r%-50s\r"
  fi

  if ! ps -p "$npm_pid" > /dev/null 2>&1; then
    printf "  ${RED}✗${R} Server konnte nicht gestartet werden\n\n"
    exit 1
  fi

  printf "  ${GRN}✓${R} Server läuft!\n"
  echo ""

  # Show quick links
  local port
  port=$(grep -E "^PORT=" "${SCRIPT_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "3000")
  local url="http://localhost:${port}"

  printf "  ${GRAY}┌─ Zugriff ────────────────────────────────────────────────┐${R}\n"
  printf "  ${GRAY}│${R}                                                         ${GRAY}│${R}\n"
  printf "  ${GRAY}│${R}  🌐 ${CYN}%-49s${GRAY}│${R}\n" "$url"
  printf "  ${GRAY}│${R}  📱 ${GRAY}(auf allen Geräten im Netzwerk erreichbar)   │${R}\n"
  printf "  ${GRAY}│${R}                                                         ${GRAY}│${R}\n"
  printf "  ${GRAY}└─────────────────────────────────────────────────────────────┘${R}\n"
  echo ""

  # Keep running
  wait "$npm_pid"
}

# ─── Main ────────────────────────────────────────────────────
main() {
  show_banner
  check_requirements
  start_server
}

main "$@"
