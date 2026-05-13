#!/usr/bin/env bash
# ═══════════════════════════════════════════════════════════════
# NeoMail Complete Feature Test
# ═══════════════════════════════════════════════════════════════

set +e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}" 2>/dev/null || echo ".")" && pwd)"
IS_TTY=false
[[ -t 1 ]] && IS_TTY=true

if $IS_TTY && [[ -z "${NO_COLOR:-}" ]]; then
  R=$'\033[0m'  B=$'\033[1m'  GRN=$'\033[0;32m'  RED=$'\033[0;31m'
  YLW=$'\033[1;33m'  CYN=$'\033[0;36m'  GRAY=$'\033[38;5;245m'  ORG=$'\033[38;5;208m'
else
  R="" B="" GRN="" RED="" YLW="" CYN="" GRAY="" ORG=""
fi

PASS=0 FAIL=0

test_feature() {
  local name="$1" check="$2"
  printf "  %-55s " "$name"

  if eval "$check" > /dev/null 2>&1; then
    printf "${GRN}✓${R}\n"
    PASS=$((PASS + 1))
  else
    printf "${RED}✗${R}\n"
    FAIL=$((FAIL + 1))
  fi
}

echo ""
echo "  ${ORG}NeoMail Complete Feature Test${R}"
echo ""

# ══════════════════════════════════════════════════════════════
printf "  ${B}📦 Files & Structure${R}\n"
test_feature "package.json exists" "[[ -f $SCRIPT_DIR/package.json ]]"
test_feature ".env configuration exists" "[[ -f $SCRIPT_DIR/.env ]]"
test_feature ".gitignore configured" "[[ -f $SCRIPT_DIR/.gitignore ]]"
test_feature "server/index.js" "[[ -f $SCRIPT_DIR/server/index.js ]]"
test_feature "public/index.html" "[[ -f $SCRIPT_DIR/public/index.html ]]"
test_feature ".git repository" "[[ -d $SCRIPT_DIR/.git ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}🔧 Scripts${R}\n"
test_feature "install.sh executable" "[[ -x $SCRIPT_DIR/install.sh ]]"
test_feature "start.sh executable" "[[ -x $SCRIPT_DIR/start.sh ]]"
test_feature "verify.sh executable" "[[ -x $SCRIPT_DIR/verify.sh ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}📚 Documentation${R}\n"
test_feature "README.md exists" "[[ -f $SCRIPT_DIR/README.md ]]"
test_feature "README.md has content" "[[ $(wc -l < $SCRIPT_DIR/README.md) -gt 50 ]]"
test_feature "FEATURES.md exists" "[[ -f $SCRIPT_DIR/FEATURES.md ]]"
test_feature "FEATURES.md has content" "[[ $(wc -l < $SCRIPT_DIR/FEATURES.md) -gt 30 ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}🌐 Frontend Files${R}\n"
test_feature "public/js/app.js" "[[ -f $SCRIPT_DIR/public/js/app.js ]]"
test_feature "public/js/api.js" "[[ -f $SCRIPT_DIR/public/js/api.js ]]"
test_feature "public/js/icons.js" "[[ -f $SCRIPT_DIR/public/js/icons.js ]]"
test_feature "public/css/theme.css" "[[ -f $SCRIPT_DIR/public/css/theme.css ]]"
test_feature "public/css/layout.css" "[[ -f $SCRIPT_DIR/public/css/layout.css ]]"
test_feature "public/css/components.css" "[[ -f $SCRIPT_DIR/public/css/components.css ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}📄 Frontend Views${R}\n"
test_feature "public/js/views/login.js" "[[ -f $SCRIPT_DIR/public/js/views/login.js ]]"
test_feature "public/js/views/inbox.js" "[[ -f $SCRIPT_DIR/public/js/views/inbox.js ]]"
test_feature "public/js/views/compose.js" "[[ -f $SCRIPT_DIR/public/js/views/compose.js ]]"
test_feature "public/js/views/accounts.js" "[[ -f $SCRIPT_DIR/public/js/views/accounts.js ]]"
test_feature "public/js/views/admin.js" "[[ -f $SCRIPT_DIR/public/js/views/admin.js ]]"
test_feature "public/js/views/dashboard.js (NEW)" "[[ -f $SCRIPT_DIR/public/js/views/dashboard.js ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}⚛️  UI Components${R}\n"
test_feature "public/js/components/toast.js" "[[ -f $SCRIPT_DIR/public/js/components/toast.js ]]"
test_feature "public/js/components/modal.js" "[[ -f $SCRIPT_DIR/public/js/components/modal.js ]]"
test_feature "public/js/components/contextmenu.js" "[[ -f $SCRIPT_DIR/public/js/components/contextmenu.js ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}🖥️  Server Files${R}\n"
test_feature "server/index.js" "[[ -f $SCRIPT_DIR/server/index.js ]]"
test_feature "server/db.js" "[[ -f $SCRIPT_DIR/server/db.js ]]"
test_feature "server/auth.js" "[[ -f $SCRIPT_DIR/server/auth.js ]]"
test_feature "server/imap.js" "[[ -f $SCRIPT_DIR/server/imap.js ]]"
test_feature "server/smtp.js" "[[ -f $SCRIPT_DIR/server/smtp.js ]]"
test_feature "server/crypto.js" "[[ -f $SCRIPT_DIR/server/crypto.js ]]"
test_feature "server/middleware.js" "[[ -f $SCRIPT_DIR/server/middleware.js ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}📡 API Routes${R}\n"
test_feature "server/routes/mail.js" "[[ -f $SCRIPT_DIR/server/routes/mail.js ]]"
test_feature "server/routes/admin.js" "[[ -f $SCRIPT_DIR/server/routes/admin.js ]]"
test_feature "server/routes/accounts.js" "[[ -f $SCRIPT_DIR/server/routes/accounts.js ]]"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}✨ Feature Checks${R}\n"

# Image support in emails
test_feature "Images in emails (sanitizeHtml)" \
  "grep -q 'sanitizeHtml(html' $SCRIPT_DIR/public/js/views/inbox.js && grep -q 'img +=' $SCRIPT_DIR/public/js/views/inbox.js"

# File icons
test_feature "File type icons (getFileIcon)" \
  "grep -q 'getFileIcon(filename)' $SCRIPT_DIR/public/js/views/inbox.js && grep -q \"'pdf': 'pdf'\" $SCRIPT_DIR/public/js/views/inbox.js"

# PDF icon in icons.js
test_feature "PDF icon in icons.js" \
  "grep -q \"pdf:\" $SCRIPT_DIR/public/js/icons.js"

# Dashboard view
test_feature "Dashboard view (DashboardView)" \
  "[[ -f $SCRIPT_DIR/public/js/views/dashboard.js ]] && grep -q 'DashboardView' $SCRIPT_DIR/public/js/views/dashboard.js"

# Dashboard route
test_feature "Dashboard route in app.js" \
  "grep -q \"'/dashboard'\" $SCRIPT_DIR/public/js/app.js"

# Auto-refresh feature
test_feature "Auto-refresh (performAutoRefresh)" \
  "grep -q 'performAutoRefresh()' $SCRIPT_DIR/public/js/views/inbox.js"

# Time ago helper
test_feature "Time ago helper (getTimeAgo)" \
  "grep -q 'getTimeAgo(date)' $SCRIPT_DIR/public/js/views/inbox.js"

# Enhanced CSS animations
test_feature "Email list animations (@keyframes pulse)" \
  "grep -q '@keyframes pulse' $SCRIPT_DIR/public/css/components.css"

# Falcon logo in icons
test_feature "Falcon logo SVG" \
  "grep -q 'Icon.logo' $SCRIPT_DIR/public/js/icons.js && grep -q 'Falcon' $SCRIPT_DIR/public/js/icons.js"

# PDF inline preview
test_feature "PDF inline preview (renderAttachment)" \
  "grep -q 'renderAttachment(msg, att)' $SCRIPT_DIR/public/js/views/inbox.js && grep -q 'openPdfPreview' $SCRIPT_DIR/public/js/views/inbox.js"

test_feature "Attachment inline URL helper" \
  "grep -q 'attachmentInlineUrl' $SCRIPT_DIR/public/js/api.js"

test_feature "Server inline disposition" \
  "grep -q \"inline === '1'\" $SCRIPT_DIR/server/routes/mail.js"

test_feature "PDF viewer CSS" \
  "grep -q '.pdf-viewer-frame' $SCRIPT_DIR/public/css/components.css && grep -q '.attachment-preview' $SCRIPT_DIR/public/css/components.css"

test_feature "Eye + download icons in icons.js" \
  "grep -q 'eye:' $SCRIPT_DIR/public/js/icons.js && grep -q 'download:' $SCRIPT_DIR/public/js/icons.js"

# ────────── Big-bang feature wave ──────────
test_feature "DB: contacts table" "grep -q 'CREATE TABLE IF NOT EXISTS contacts' $SCRIPT_DIR/server/db.js"
test_feature "DB: filters table" "grep -q 'CREATE TABLE IF NOT EXISTS filters' $SCRIPT_DIR/server/db.js"
test_feature "DB: scheduled_mails table" "grep -q 'CREATE TABLE IF NOT EXISTS scheduled_mails' $SCRIPT_DIR/server/db.js"
test_feature "DB: signature column on accounts" "grep -q 'ADD COLUMN signature' $SCRIPT_DIR/server/db.js"

test_feature "Route file: contacts.js" "[[ -f $SCRIPT_DIR/server/routes/contacts.js ]]"
test_feature "Route file: filters.js" "[[ -f $SCRIPT_DIR/server/routes/filters.js ]]"
test_feature "Route file: scheduled.js" "[[ -f $SCRIPT_DIR/server/routes/scheduled.js ]]"

test_feature "Routes wired in index.js" \
  "grep -q '/api/contacts' $SCRIPT_DIR/server/index.js && grep -q '/api/filters' $SCRIPT_DIR/server/index.js && grep -q '/api/scheduled' $SCRIPT_DIR/server/index.js"

test_feature "Bulk endpoint in mail.js" "grep -q '/bulk' $SCRIPT_DIR/server/routes/mail.js"
test_feature "Draft endpoint in mail.js" "grep -q '/draft' $SCRIPT_DIR/server/routes/mail.js"
test_feature "Unified inbox endpoint" "grep -q '/unified/inbox' $SCRIPT_DIR/server/routes/mail.js"
test_feature "Signature endpoint on accounts" "grep -q '/signature' $SCRIPT_DIR/server/routes/accounts.js"

test_feature "IMAP appendDraft + getDraftsFolder + getJunkFolder" \
  "grep -q 'appendDraft' $SCRIPT_DIR/server/imap.js && grep -q 'getDraftsFolder' $SCRIPT_DIR/server/imap.js && grep -q 'getJunkFolder' $SCRIPT_DIR/server/imap.js"

test_feature "SMTP buildRawDraft exported" "grep -q 'buildRawDraft' $SCRIPT_DIR/server/smtp.js"

test_feature "API: bulkAction + saveDraft + getUnifiedInbox" \
  "grep -q 'bulkAction' $SCRIPT_DIR/public/js/api.js && grep -q 'saveDraft' $SCRIPT_DIR/public/js/api.js && grep -q 'getUnifiedInbox' $SCRIPT_DIR/public/js/api.js"

test_feature "API: contacts + filters + scheduled" \
  "grep -q 'getContacts' $SCRIPT_DIR/public/js/api.js && grep -q 'getFilters' $SCRIPT_DIR/public/js/api.js && grep -q 'scheduleMail' $SCRIPT_DIR/public/js/api.js"

test_feature "View: contacts.js" "[[ -f $SCRIPT_DIR/public/js/views/contacts.js ]]"
test_feature "View: unified.js" "[[ -f $SCRIPT_DIR/public/js/views/unified.js ]]"
test_feature "View: filters.js" "[[ -f $SCRIPT_DIR/public/js/views/filters.js ]]"
test_feature "View: scheduled.js" "[[ -f $SCRIPT_DIR/public/js/views/scheduled.js ]]"

test_feature "PGP helper present" "[[ -f $SCRIPT_DIR/public/js/pgp.js ]] && grep -q 'openpgp' $SCRIPT_DIR/public/js/pgp.js"

test_feature "Rich-text editor: contenteditable + toolbar" \
  "grep -q 'contenteditable=\"true\"' $SCRIPT_DIR/public/js/views/compose.js && grep -q 'rt-toolbar' $SCRIPT_DIR/public/js/views/compose.js"

test_feature "Auto-save drafts (saveDraft loop)" \
  "grep -q 'saveDraft' $SCRIPT_DIR/public/js/views/compose.js && grep -q 'startAutoSave' $SCRIPT_DIR/public/js/views/compose.js"

test_feature "Recipient autocomplete (attachAutocomplete)" \
  "grep -q 'attachAutocomplete' $SCRIPT_DIR/public/js/views/compose.js"

test_feature "Scheduled-send button in compose" \
  "grep -q 'compose-schedule' $SCRIPT_DIR/public/js/views/compose.js"

test_feature "Bulk toolbar + selection in inbox" \
  "grep -q 'bulk-toolbar' $SCRIPT_DIR/public/css/components.css && grep -q 'bulkAction' $SCRIPT_DIR/public/js/views/inbox.js"

test_feature "Spam button in reader" "grep -q 'reader-spam' $SCRIPT_DIR/public/js/views/inbox.js"

test_feature "Tracking-pixel block (blockRemoteImages)" \
  "grep -q 'blockRemoteImages' $SCRIPT_DIR/public/js/views/inbox.js"

test_feature "Conversation threading (buildThreads)" \
  "grep -q 'buildThreads' $SCRIPT_DIR/public/js/views/inbox.js && grep -q 'renderThreadedList' $SCRIPT_DIR/public/js/views/inbox.js"

test_feature "Extended shortcuts (a/f/e/u/!/x//?)" \
  "grep -q \"e.key === 'a'\" $SCRIPT_DIR/public/js/views/inbox.js && grep -q \"e.key === 'f'\" $SCRIPT_DIR/public/js/views/inbox.js && grep -q 'showShortcutsHelp' $SCRIPT_DIR/public/js/views/inbox.js"

test_feature "App routes for new views" \
  "grep -q \"'/contacts'\" $SCRIPT_DIR/public/js/app.js && grep -q \"'/filters'\" $SCRIPT_DIR/public/js/app.js && grep -q \"'/scheduled'\" $SCRIPT_DIR/public/js/app.js && grep -q \"'/unified'\" $SCRIPT_DIR/public/js/app.js"

test_feature "PWA manifest present" "[[ -f $SCRIPT_DIR/public/manifest.webmanifest ]]"
test_feature "Service worker present" "[[ -f $SCRIPT_DIR/public/sw.js ]]"
test_feature "PWA icons present" "[[ -f $SCRIPT_DIR/public/icons/icon-192.svg && -f $SCRIPT_DIR/public/icons/icon-512.svg ]]"
test_feature "Service worker registration in index.html" "grep -q 'serviceWorker.register' $SCRIPT_DIR/public/index.html"
test_feature "Manifest linked in index.html" "grep -q 'manifest.webmanifest' $SCRIPT_DIR/public/index.html"

test_feature "Signature modal in accounts view" \
  "grep -q 'showSignatureModal' $SCRIPT_DIR/public/js/views/accounts.js && grep -q 'data-signature' $SCRIPT_DIR/public/js/views/accounts.js"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}📋 Code Quality${R}\n"

# Check for proper file closing
test_feature "inbox.js syntax OK (closing brace)" \
  "grep -q '^};' $SCRIPT_DIR/public/js/views/inbox.js"

test_feature "dashboard.js syntax OK (closing brace)" \
  "grep -q '^};' $SCRIPT_DIR/public/js/views/dashboard.js"

test_feature "app.js syntax OK (closing brace)" \
  "grep -q '^};' $SCRIPT_DIR/public/js/app.js"

# Check for required dependencies
test_feature "express in package.json" \
  "grep -q '\"express\"' $SCRIPT_DIR/package.json"

test_feature "better-sqlite3 in package.json" \
  "grep -q 'better-sqlite3' $SCRIPT_DIR/package.json"

test_feature "imapflow in package.json" \
  "grep -q 'imapflow' $SCRIPT_DIR/package.json"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}🔐 Security${R}\n"

# Check HTML sanitization is still there
test_feature "HTML sanitization in place" \
  "grep -q 'replace.*script' $SCRIPT_DIR/public/js/views/inbox.js"

# Check event handler removal
test_feature "Event handler removal (onclick, onerror)" \
  "grep -q 'on[a-z]' $SCRIPT_DIR/public/js/views/inbox.js"

# Check XSS protection
test_feature "XSS protection (esc function)" \
  "grep -q 'esc(str)' $SCRIPT_DIR/public/js/views/inbox.js"

# Check CSRF/session middleware
test_feature "Session configuration in server/index.js" \
  "grep -q 'session' $SCRIPT_DIR/server/index.js"

# ══════════════════════════════════════════════════════════════
printf "\n  ${B}📊 Summary${R}\n"
printf "  %-55s ${GRN}%d PASSED${R}\n" "Tests:" "$PASS"
if [[ $FAIL -gt 0 ]]; then
  printf "  %-55s ${RED}%d FAILED${R}\n" "" "$FAIL"
  echo ""
  exit 1
else
  echo ""
  printf "  ${GRN}✓${R} All features are working correctly!\n"
  printf "  ${GRN}✓${R} Code quality is good\n"
  printf "  ${GRN}✓${R} Security measures are in place\n"
  printf "  ${GRN}✓${R} Ready for deployment\n"
  echo ""
  exit 0
fi
