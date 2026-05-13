#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# NeoMail Installer — Animated Setup Script
# ═══════════════════════════════════════════════════════════════

# Disable strict mode pitfalls — we handle errors manually
set +e

# ─── Globals ──────────────────────────────────────────────────
INSTALL_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}" 2>/dev/null || echo ".")" && pwd)"
LOG_FILE="${INSTALL_DIR}/.install.log"
SPINNER_PID=""
PORT=3000
NODE_MIN=18
PKG_MGR=""
SETUP_KEY=""
IS_TTY=false
COLS=80

[[ -t 1 ]] && IS_TTY=true
if $IS_TTY; then COLS=$(tput cols 2>/dev/null || echo 80); fi

# ─── Colors (disabled if not TTY or NO_COLOR set) ────────────
if $IS_TTY && [[ -z "${NO_COLOR:-}" ]]; then
  R=$'\033[0m'  B=$'\033[1m'  DIM=$'\033[2m'
  RED=$'\033[0;31m'  GRN=$'\033[0;32m'  YLW=$'\033[1;33m'
  CYN=$'\033[0;36m'  WHT=$'\033[1;37m'  GRAY=$'\033[38;5;245m'
  ORG=$'\033[38;5;208m'  ORG2=$'\033[38;5;214m'  ORG3=$'\033[38;5;202m'
else
  R="" B="" DIM="" RED="" GRN="" YLW="" CYN="" WHT="" GRAY="" ORG="" ORG2="" ORG3=""
fi

# ─── Cleanup (always runs) ───────────────────────────────────
cleanup() {
  if [[ -n "$SPINNER_PID" ]]; then
    kill "$SPINNER_PID" 2>/dev/null
    wait "$SPINNER_PID" 2>/dev/null
    SPINNER_PID=""
  fi
  $IS_TTY && tput cnorm 2>/dev/null
  true
}
trap cleanup EXIT INT TERM HUP

# ─── Helpers ─────────────────────────────────────────────────
log() { echo "[$(date '+%H:%M:%S')] $*" >> "$LOG_FILE"; }

die() {
  printf "\n  ${RED}✕ FEHLER:${R} %s\n\n" "$1" >&2
  log "FATAL: $1"
  exit 1
}

start_spinner() {
  local msg="$1"
  if ! $IS_TTY; then printf "  ... %s\n" "$msg"; return; fi
  tput civis 2>/dev/null
  (
    local frames=("⠋" "⠙" "⠹" "⠸" "⠼" "⠴" "⠦" "⠧" "⠇" "⠏")
    local i=0
    while true; do
      printf "\r  ${ORG}%s${R} ${GRAY}%s${R}  " "${frames[$((i % 10))]}" "$msg"
      sleep 0.08
      i=$((i + 1))
    done
  ) &
  SPINNER_PID=$!
  disown "$SPINNER_PID" 2>/dev/null
}

stop_spinner() {
  local status="$1" msg="$2"
  if [[ -n "$SPINNER_PID" ]]; then
    kill "$SPINNER_PID" 2>/dev/null
    wait "$SPINNER_PID" 2>/dev/null
    SPINNER_PID=""
  fi
  local icon
  case "$status" in
    ok)   icon="${GRN}✓${R}" ;;
    warn) icon="${YLW}⚠${R}" ;;
    *)    icon="${RED}✕${R}" ;;
  esac
  if $IS_TTY; then
    printf "\r%-70s\r  %b %s\n" "" "$icon" "$msg"
  else
    printf "  %b %s\n" "$icon" "$msg"
  fi
  $IS_TTY && tput cnorm 2>/dev/null
  log "[$status] $msg"
}

progress_bar() {
  local cur=$1 tot=$2 label="${3:-}" w=40
  local pct=$((cur * 100 / tot))
  local filled=$((pct * w / 100))
  local empty=$((w - filled))
  local bar=""
  local i
  for ((i=0; i<filled; i++)); do bar+="█"; done
  for ((i=0; i<empty; i++)); do bar+="░"; done
  if $IS_TTY; then
    printf "\r  ${ORG}[%s]${R} ${WHT}%3d%%${R} ${GRAY}%s${R}  " "$bar" "$pct" "$label"
  fi
}

section() {
  echo ""
  printf "  %b▸%b %b%s%b\n" "$ORG" "$R" "$B" "$1" "$R"
  printf "  %b%s%b\n" "$GRAY" "$(printf '─%.0s' $(seq 1 55))" "$R"
}

# ─── Logo ────────────────────────────────────────────────────
show_logo() {
  $IS_TTY && clear 2>/dev/null
  echo ""
  local -a logo=(
    "    ███╗   ██╗███████╗ ██████╗ ███╗   ███╗ █████╗ ██╗██╗     "
    "    ████╗  ██║██╔════╝██╔═══██╗████╗ ████║██╔══██╗██║██║     "
    "    ██╔██╗ ██║█████╗  ██║   ██║██╔████╔██║███████║██║██║     "
    "    ██║╚██╗██║██╔══╝  ██║   ██║██║╚██╔╝██║██╔══██║██║██║     "
    "    ██║ ╚████║███████╗╚██████╔╝██║ ╚═╝ ██║██║  ██║██║███████╗"
    "    ╚═╝  ╚═══╝╚══════╝ ╚═════╝ ╚═╝     ╚═╝╚═╝  ╚═╝╚═╝╚══════╝"
  )
  local -a clrs=("$ORG3" "$ORG" "$ORG2" "$ORG" "$ORG2" "$ORG3")
  local i
  for i in "${!logo[@]}"; do
    printf "  %b%s%b\n" "${clrs[$i]}" "${logo[$i]}" "$R"
    $IS_TTY && sleep 0.08
  done
  echo ""
  # Animated divider line
  if $IS_TTY; then
    local line="━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━"
    printf "  %b%s%b\n" "$GRAY" "$line" "$R"
    sleep 0.1
  else
    printf "  %b%s%b\n" "$GRAY" "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" "$R"
  fi
  echo ""
  printf "  %b🦅 NeoMail — Ultimate Web Mail Client%b\n" "$ORG2" "$R"
  printf "  %bDark Theme • Orange Neon • OpenID Connect • IMAP/SMTP%b\n" "$GRAY" "$R"
  echo ""
  if $IS_TTY; then
    printf "  %b%s%b\n" "$GRAY" "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" "$R"
    sleep 0.1
  else
    printf "  %b%s%b\n" "$GRAY" "━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━━" "$R"
  fi
  echo ""
  $IS_TTY && sleep 0.2
}

# ─── System Checks ──────────────────────────────────────────
check_os() {
  start_spinner "Betriebssystem erkennen..."
  $IS_TTY && sleep 0.4
  local os_name="Unknown"
  if [[ -f /etc/os-release ]]; then
    os_name="$(. /etc/os-release 2>/dev/null && echo "${PRETTY_NAME:-Linux}")"
  elif [[ "$(uname -s)" == "Darwin" ]]; then
    os_name="macOS $(sw_vers -productVersion 2>/dev/null || echo "")"
  else
    os_name="$(uname -s 2>/dev/null || echo "Unknown")"
  fi
  # Detect package manager
  PKG_MGR=""
  local pm
  for pm in apt-get dnf yum pacman zypper brew apk; do
    if command -v "$pm" &>/dev/null; then
      PKG_MGR="${pm/apt-get/apt}"
      break
    fi
  done
  stop_spinner "ok" "System: ${os_name} (${PKG_MGR:-kein Paketmanager})"
}

check_command() {
  local cmd="$1" label="$2" required="${3:-true}"
  start_spinner "${label} prüfen..."
  $IS_TTY && sleep 0.3
  if command -v "$cmd" &>/dev/null; then
    local ver
    ver=$("$cmd" --version 2>/dev/null | head -1 | grep -oE '[0-9]+\.[0-9]+[.0-9]*' | head -1)
    stop_spinner "ok" "${label} v${ver:-?}"
    return 0
  else
    if [[ "$required" == "true" ]]; then
      stop_spinner "fail" "${label} nicht gefunden!"
    else
      stop_spinner "warn" "${label} nicht gefunden (optional)"
    fi
    return 1
  fi
}

check_node() {
  start_spinner "Node.js prüfen..."
  $IS_TTY && sleep 0.3
  if ! command -v node &>/dev/null; then
    stop_spinner "fail" "Node.js nicht gefunden!"
    return 1
  fi
  local ver major
  ver="$(node -v 2>/dev/null | tr -d 'v')"
  major="${ver%%.*}"
  if [[ -z "$major" ]] || [[ "$major" -lt "$NODE_MIN" ]] 2>/dev/null; then
    stop_spinner "fail" "Node.js v${ver:-?} zu alt (min. v${NODE_MIN})"
    return 1
  fi
  stop_spinner "ok" "Node.js v${ver}"
  return 0
}

# ─── Install Node.js ────────────────────────────────────────
install_node() {
  echo ""
  printf "  %bNode.js wird benötigt.%b Versuche Installation...\n\n" "$YLW" "$R"
  case "$PKG_MGR" in
    apt)
      start_spinner "NodeSource Repository hinzufügen..."
      if curl -fsSL https://deb.nodesource.com/setup_20.x 2>>"$LOG_FILE" | sudo -E bash - >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Repository hinzugefügt"
      else stop_spinner "fail" "Repository fehlgeschlagen"; return 1; fi
      start_spinner "Node.js installieren..."
      if sudo apt-get install -y nodejs >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Node.js installiert"
      else stop_spinner "fail" "apt install fehlgeschlagen"; return 1; fi
      ;;
    dnf|yum)
      start_spinner "NodeSource Repository hinzufügen..."
      if curl -fsSL https://rpm.nodesource.com/setup_20.x 2>>"$LOG_FILE" | sudo bash - >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Repository hinzugefügt"
      else stop_spinner "fail" "Repository fehlgeschlagen"; return 1; fi
      start_spinner "Node.js installieren..."
      if sudo "$PKG_MGR" install -y nodejs >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Node.js installiert"
      else stop_spinner "fail" "Install fehlgeschlagen"; return 1; fi
      ;;
    pacman)
      start_spinner "Node.js installieren (pacman)..."
      if sudo pacman -S --noconfirm nodejs npm >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Installiert"
      else stop_spinner "fail" "pacman fehlgeschlagen"; return 1; fi
      ;;
    zypper)
      start_spinner "Node.js installieren (zypper)..."
      if sudo zypper install -y nodejs20 >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Installiert"
      else stop_spinner "fail" "zypper fehlgeschlagen"; return 1; fi
      ;;
    brew)
      start_spinner "Node.js installieren (brew)..."
      if brew install node >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Installiert"
      else stop_spinner "fail" "brew fehlgeschlagen"; return 1; fi
      ;;
    apk)
      start_spinner "Node.js installieren (apk)..."
      if sudo apk add --no-cache nodejs npm >>"$LOG_FILE" 2>&1; then
        stop_spinner "ok" "Installiert"
      else stop_spinner "fail" "apk fehlgeschlagen"; return 1; fi
      ;;
    *)
      printf "  %bBitte Node.js >= v%s manuell installieren:%b\n" "$RED" "$NODE_MIN" "$R"
      printf "  %bhttps://nodejs.org/en/download%b\n" "$CYN" "$R"
      return 1
      ;;
  esac
  # Rehash PATH
  hash -r 2>/dev/null
  return 0
}

# ─── Find Free Port ─────────────────────────────────────────
find_free_port() {
  local port="$1"
  start_spinner "Freien Port suchen ab ${port}..."
  $IS_TTY && sleep 0.3

  local max_tries=100 tries=0
  while [[ $tries -lt $max_tries ]]; do
    local in_use=false

    # Method 1: ss
    if command -v ss &>/dev/null; then
      if ss -tln 2>/dev/null | grep -qE "[: ]${port}\b"; then
        in_use=true
      fi
    # Method 2: netstat
    elif command -v netstat &>/dev/null; then
      if netstat -tln 2>/dev/null | grep -qE "[: ]${port}\b"; then
        in_use=true
      fi
    # Method 3: lsof
    elif command -v lsof &>/dev/null; then
      if lsof -iTCP:"$port" -sTCP:LISTEN &>/dev/null; then
        in_use=true
      fi
    # Method 4: Node.js probe
    elif command -v node &>/dev/null; then
      if ! node -e "
        const s = require('net').createServer();
        s.once('error', () => process.exit(1));
        s.listen($port, '127.0.0.1', () => { s.close(); process.exit(0); });
      " 2>/dev/null; then
        in_use=true
      fi
    else
      # No tool available — just use default
      break
    fi

    if ! $in_use; then break; fi
    port=$((port + 1))
    tries=$((tries + 1))
  done

  if [[ $tries -ge $max_tries ]]; then
    stop_spinner "warn" "Kein freier Port gefunden, nutze ${port}"
  else
    stop_spinner "ok" "Port ${port} ist frei"
  fi
  PORT=$port
}

# ─── Generate Secrets ───────────────────────────────────────
generate_secret() {
  local len="${1:-64}"
  if command -v openssl &>/dev/null; then
    openssl rand -hex 32 2>/dev/null && return
  fi
  if [[ -r /dev/urandom ]]; then
    if command -v xxd &>/dev/null; then
      head -c 32 /dev/urandom | xxd -p -c 64 2>/dev/null && return
    elif command -v od &>/dev/null; then
      head -c 32 /dev/urandom | od -An -tx1 2>/dev/null | tr -d ' \n' && echo && return
    fi
  fi
  # Last resort: date-based (less secure but functional)
  echo "$(date +%s%N)$(hostname)$$" | sha256sum 2>/dev/null | head -c 64 || \
  echo "$(date +%s)$(hostname)$$$(head -c 100 /proc/stat 2>/dev/null)" | md5sum | head -c 64
}

# ─── NPM Install ────────────────────────────────────────────
npm_install() {
  if [[ ! -f "${INSTALL_DIR}/package.json" ]]; then
    die "package.json nicht gefunden in ${INSTALL_DIR}"
  fi

  # Check if node_modules already exists and is recent
  if [[ -d "${INSTALL_DIR}/node_modules" ]]; then
    start_spinner "Bestehende Dependencies prüfen..."
    $IS_TTY && sleep 0.3
    local pkg_count
    pkg_count=$(find "${INSTALL_DIR}/node_modules" -maxdepth 1 -type d 2>/dev/null | wc -l)
    if [[ "$pkg_count" -gt 10 ]]; then
      stop_spinner "ok" "${pkg_count} Pakete bereits vorhanden"
      return 0
    fi
    stop_spinner "warn" "Unvollständig — installiere neu"
  fi

  start_spinner "Dependencies installieren (kann 30-60s dauern)..."
  log "Running: npm install in ${INSTALL_DIR}"

  local npm_out
  npm_out=$(cd "$INSTALL_DIR" && npm install --loglevel=error 2>&1)
  local rc=$?

  if [[ $rc -eq 0 ]]; then
    local pkg_count
    pkg_count=$(find "${INSTALL_DIR}/node_modules" -maxdepth 1 -type d 2>/dev/null | wc -l)
    stop_spinner "ok" "${pkg_count} Pakete installiert"
    log "npm install success: ${pkg_count} packages"
  else
    stop_spinner "fail" "npm install fehlgeschlagen!"
    log "npm install FAILED: ${npm_out}"
    printf "\n  %bDetails:%b %s\n" "$RED" "$R" "$LOG_FILE"
    echo "$npm_out" >> "$LOG_FILE"
    return 1
  fi
}

# ─── Configure .env ─────────────────────────────────────────
configure_env() {
  start_spinner "Umgebung konfigurieren..."
  $IS_TTY && sleep 0.3

  # Don't overwrite existing .env unless it's the template
  if [[ -f "${INSTALL_DIR}/.env" ]]; then
    if grep -q "change-me" "${INSTALL_DIR}/.env" 2>/dev/null; then
      log ".env exists but contains defaults — regenerating"
    else
      stop_spinner "warn" ".env existiert bereits — wird nicht überschrieben"
      # Read existing SETUP_KEY
      SETUP_KEY=$(grep -E "^SETUP_KEY=" "${INSTALL_DIR}/.env" 2>/dev/null | cut -d= -f2)
      PORT=$(grep -E "^PORT=" "${INSTALL_DIR}/.env" 2>/dev/null | cut -d= -f2 || echo "$PORT")
      return 0
    fi
  fi

  local session_secret
  session_secret=$(generate_secret)
  SETUP_KEY=$(generate_secret | head -c 16)

  cat > "${INSTALL_DIR}/.env" << ENVEOF
# NeoMail Configuration — Generated $(date '+%Y-%m-%d %H:%M:%S')

PORT=${PORT}
HOST=0.0.0.0

SESSION_SECRET=${session_secret}
SETUP_KEY=${SETUP_KEY}

BASE_URL=http://localhost:${PORT}
ENVEOF

  if [[ -f "${INSTALL_DIR}/.env" ]]; then
    chmod 600 "${INSTALL_DIR}/.env" 2>/dev/null
    stop_spinner "ok" ".env erstellt (chmod 600)"
  else
    stop_spinner "fail" ".env konnte nicht erstellt werden"
    return 1
  fi
}

# ─── Verify Installation ────────────────────────────────────
verify_installation() {
  local -a files=(
    "package.json" "node_modules" ".env"
    "server/index.js" "server/db.js" "server/auth.js"
    "server/imap.js" "server/smtp.js" "server/crypto.js"
    "server/routes/admin.js" "server/routes/mail.js"
    "public/index.html" "public/css/theme.css"
    "public/js/app.js" "public/js/views/inbox.js"
  )
  local total=${#files[@]} ok=0 i

  if $IS_TTY; then tput civis 2>/dev/null; fi
  for i in "${!files[@]}"; do
    local f="${files[$i]}"
    progress_bar $((i + 1)) "$total" "$f"
    $IS_TTY && sleep 0.06
    if [[ -e "${INSTALL_DIR}/${f}" ]]; then
      ok=$((ok + 1))
    else
      log "MISSING: ${f}"
    fi
  done
  $IS_TTY && echo ""
  $IS_TTY && tput cnorm 2>/dev/null

  if [[ $ok -eq $total ]]; then
    printf "  %b✓%b Alle %d Dateien vorhanden\n" "$GRN" "$R" "$total"
  else
    printf "  %b⚠%b %d/%d Dateien vorhanden\n" "$YLW" "$R" "$ok" "$total"
    printf "  %bFehlende Dateien siehe: %s%b\n" "$GRAY" "$LOG_FILE" "$R"
  fi
}

# ─── Success Banner ─────────────────────────────────────────
show_success() {
  local key="$1"
  local url="http://localhost:${PORT}"
  echo ""
  echo ""

  # Animated success banner
  if $IS_TTY; then
    local lines=(
      "╔════════════════════════════════════════════════════════════╗"
      "║                                                            ║"
      "║  ✨  Installation erfolgreich!  ✨                        ║"
      "║                                                            ║"
      "╠════════════════════════════════════════════════════════════╣"
      "║                                                            ║"
      "║  🌐 Server URL:  $url"
      "║  🔑 Setup Key:   $key"
      "║                                                            ║"
      "╠════════════════════════════════════════════════════════════╣"
      "║                                                            ║"
      "║  📋 Nächste Schritte:                                      ║"
      "║                                                            ║"
      "║  1️⃣  Server starten:    ./start.sh oder npm run dev      ║"
      "║  2️⃣  Browser öffnen:    $url"
      "║  3️⃣  Setup-Assistent:   \"Ersteinrichtung\" klicken        ║"
      "║  4️⃣  OIDC Provider:     konfigurieren                     ║"
      "║  5️⃣  E-Mail hinzufügen: E-Mail Konten → Konto hinzufügen ║"
      "║                                                            ║"
      "╚════════════════════════════════════════════════════════════╝"
    )

    for line in "${lines[@]}"; do
      printf "  ${ORG}%s${R}\n" "$line"
      sleep 0.08
    done
  else
    printf "  ${ORG}╔════════════════════════════════════════════════════════════╗${R}\n"
    printf "  ${ORG}║${R}                                                            ${ORG}║${R}\n"
    printf "  ${ORG}║${R}  ${WHT}✨  Installation erfolgreich!  ✨${R}                        ${ORG}║${R}\n"
    printf "  ${ORG}║${R}                                                            ${ORG}║${R}\n"
    printf "  ${ORG}╠════════════════════════════════════════════════════════════╣${R}\n"
    printf "  ${ORG}║${R}  🌐 Server URL:  ${CYN}%-42s${R} ${ORG}║${R}\n" "$url"
    printf "  ${ORG}║${R}  🔑 Setup Key:   ${YLW}%-42s${R} ${ORG}║${R}\n" "$key"
    printf "  ${ORG}╚════════════════════════════════════════════════════════════╝${R}\n"
  fi
  echo ""
  echo ""

  # Ask to start — only in interactive mode
  if $IS_TTY && [[ -t 0 ]]; then
    printf "  ${ORG}▸${R} ${B}Server jetzt starten?${R} ${GRAY}[J/n]${R} "
    local answer=""
    read -r -n 1 answer 2>/dev/null || answer="n"
    echo ""
    if [[ "${answer,,}" != "n" ]]; then
      echo ""
      printf "  ${ORG}🚀${R} ${B}NeoMail startet...${R}\n"
      printf "  ${GRAY}Drücke Ctrl+C zum Beenden${R}\n\n"
      sleep 1
      cd "$INSTALL_DIR" && exec npm run dev
    fi
  fi

  echo ""
  printf "  ${GRAY}Quick Start:${R}\n"
  printf "    ${CYN}cd %s${R}\n" "$INSTALL_DIR"
  printf "    ${CYN}./start.sh${R}  ${GRAY}(empfohlen)${R}\n"
  printf "    ${CYN}npm run dev${R}\n\n"
}

# ═══════════════════════════════════════════════════════════════
# Main
# ═══════════════════════════════════════════════════════════════
main() {
  : > "$LOG_FILE"  # Clear log
  log "NeoMail Installer started at $(date)"
  log "INSTALL_DIR=${INSTALL_DIR}"
  log "IS_TTY=${IS_TTY}"

  show_logo

  # ── Phase 1: System Checks
  section "System-Überprüfung"
  check_os

  if ! check_node; then
    if ! install_node; then
      die "Node.js konnte nicht installiert werden. Bitte manuell installieren: https://nodejs.org"
    fi
    if ! check_node; then
      die "Node.js nach Installation nicht nutzbar. Bitte Terminal neu starten."
    fi
  fi

  if ! check_command "npm" "npm"; then
    die "npm wird benötigt. Bitte Node.js neu installieren: https://nodejs.org"
  fi

  check_command "git" "Git" "false"

  # ── Phase 2: Network
  section "Netzwerk-Konfiguration"
  find_free_port 3000

  # ── Phase 3: Dependencies
  section "Dependencies"
  if ! npm_install; then
    die "Dependencies konnten nicht installiert werden. Log: ${LOG_FILE}"
  fi

  # ── Phase 4: Configuration
  section "Konfiguration"
  if ! configure_env; then
    die ".env Konfiguration fehlgeschlagen"
  fi

  # ── Phase 5: Verify
  section "Installation verifizieren"
  verify_installation

  # ── Done!
  log "Installation complete!"
  show_success "$SETUP_KEY"
}

main "$@"
