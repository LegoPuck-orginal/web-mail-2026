# 🦅 NeoMail — Ultimate Web Mail Client

**Dark Theme • Orange Neon • OpenID Connect • IMAP/SMTP**

A modern, beautiful web-based email client with dark theme, custom SVG icon system, OAuth authentication, and full IMAP/SMTP support.

## ✨ Features

### 📧 Email Management
- **Full IMAP & SMTP Support** — Connect any email provider (Gmail, Outlook, custom servers)
- **Auto-Discovery** — Automatically detect server settings from email address (Mozilla ISPDB + presets)
- **TLS/STARTTLS Handling** — Intelligent port detection (465 = implicit TLS, 587 = STARTTLS)
- **Folder Management** — Sync, navigate, and manage all IMAP folders
- **Message Flags** — Mark as read/unread, star important emails
- **Search & Filter** — Quick search across messages

### 👀 Modern UI/UX
- **Dark Theme** — Eye-friendly dark mode with orange neon accents
- **Custom SVG Icons** — 30+ Lucide-style line icons + Falcon brand logo
- **Responsive Design** — Works on desktop, tablet, and mobile
- **Smooth Animations** — Pulsing unread indicators, hover effects, transitions
- **Real-time Refresh** — Auto-refresh every 60s + instant updates on tab focus

### 🔐 Security & Auth
- **OpenID Connect (OIDC)** — Flexible OAuth authentication
- **Session Management** — Secure cookie-based sessions
- **Password Encryption** — Stored securely in database
- **HTML Sanitization** — Defends against XSS in email content
- **iframe Sandboxing** — Email content rendered in isolated sandboxes

### 🎯 New Features (May 2026)
- **Images in Emails** — Display inline images and img tags
- **File Type Icons** — PDF, audio, video, document icons for attachments
- **PDF & Image Inline Preview** — Click-to-zoom modal viewer with embedded PDF iframe
- **Mailbox Dashboard** — Summary view with statistics across all accounts
- **Enhanced Email List** — Better UI with animations and visual polish
- **Auto-Refresh** — Toast notifications when new emails arrive

### ✍️ Compose & Send
- **Rich-Text Editor** — Bold, italic, underline, lists, links via contenteditable toolbar
- **Auto-Save Drafts** — Every 30s during composition, saved via IMAP APPEND to the Drafts folder
- **Per-Account Signatures** — HTML signature stored per account; appended automatically
- **Recipient Autocomplete** — Suggestions from contacts table and prior recipients
- **Scheduled Send** — Pick a future date/time; background ticker dispatches due mails every 30s
- **Attachment Upload** — Drag any file (or use the button) into the compose window

### 🗂️ Organisation
- **Bulk Actions** — Checkboxes per row; bulk delete/move/spam/read/unread/star
- **Spam Button** — Mark current or selected mails as spam (moves to Junk folder)
- **Conversation Threading** — Group replies by normalized subject; toggle in toolbar
- **Filters & Rules** — Conditions on From/To/Subject; actions: move/flag/markRead/delete; per-account or global; manual run

### 📓 Contacts & Integration
- **Address Book** — CRUD UI under `/contacts` with name/email/phone/notes
- **Auto-Capture** — Every sent recipient is upserted into contacts with a use counter
- **Autocomplete in Compose** — Suggestions from contacts in To/CC/BCC
- **Unified Inbox** — `/unified` aggregates the INBOX of every account in one chronological list

### 🛡️ Privacy
- **Tracking-Pixel Blocking** — External `<img>` from http(s) URLs blocked by default; banner + “Load images” button
- **HTML Sanitization** — Strips scripts, iframes, event handlers, dangerous URLs; preserves layout
- **iframe Sandboxing** — Email body always rendered in a sandboxed iframe (`allow-same-origin` only)
- **PGP/GPG (browser-side)** — OpenPGP.js, ECC keys (curve25519); generate, import/export, encrypt+sign or decrypt; keys live in localStorage only

### 🖥️ UI/UX
- **Keyboard Shortcuts** — `j`/`k` navigate · `c` compose · `r` reply · `a` reply-all · `f` forward · `s` star · `u` unread · `e` archive · `!` spam · `Del`/`#` delete · `x` select · `/` search · `g i`/`g s`/`g d`/`g t` go to folder · `?` help overlay
- **PWA Support** — Web App Manifest + service worker; install on desktop/mobile; cached app shell for resilient navigation (live data still requires network)
- **Dark Theme Only** — Eye-friendly throughout

### 🤔 Deferred (not in this release)
- **CardDAV Sync** — Two-way sync with Nextcloud/Apple/etc. requires implementing the WebDAV/CardDAV protocol stack and conflict resolution. Tracked for a future release; for now use the local address book or import VCF manually.

## 🚀 Quick Start

### Prerequisites
- Node.js >= 18
- npm or yarn
- (Optional) Git

### Installation & Setup

```bash
# Clone and install
git clone <repo>
cd web-mail

# Run installer (automated setup)
./install.sh

# Or manual setup
npm install
cp .env.example .env
# Edit .env with your settings
```

The **install.sh** script will:
- Check system dependencies
- Auto-install Node.js if needed
- Install npm dependencies
- Configure `.env` with random secrets
- Verify installation
- Ask if you want to start the server

### Starting the Server

```bash
# Recommended: Use start.sh (pretty + checks)
./start.sh

# Or direct npm
npm run dev

# Or production
npm start
```

### Verification

```bash
# Check all files and features
./verify.sh
```

## 📋 Configuration

Edit `.env` file:

```env
# Server
PORT=3000
HOST=0.0.0.0

# Auth (min. 32 chars)
SESSION_SECRET=your-random-secret-here
SETUP_KEY=your-setup-key-here

# OIDC Callback (for deployment)
BASE_URL=http://localhost:3000
# For production: BASE_URL=https://mail.example.com
```

## 🔧 Setup Guide

1. **Start Server** — `./start.sh` or `npm run dev`
2. **Open Browser** — `http://localhost:3000`
3. **Initial Setup** — Click "Ersteinrichtung" (Setup)
4. **Add OIDC Provider** — Configure your OAuth provider
5. **Login** — Use your OIDC credentials
6. **Add Email Account** — Navigate to "E-Mail Konten"
7. **Sync & Browse** — Your emails will sync automatically

## 📁 Project Structure

```
neomail/
├── server/              # Node.js backend
│   ├── index.js        # Express app & routes
│   ├── db.js           # SQLite database
│   ├── auth.js         # OIDC authentication
│   ├── imap.js         # IMAP client
│   ├── smtp.js         # SMTP client
│   ├── crypto.js       # Password encryption
│   └── routes/         # API endpoints
├── public/             # Frontend (static)
│   ├── index.html      # Entry point
│   ├── js/
│   │   ├── app.js      # Router
│   │   ├── icons.js    # SVG icon library
│   │   ├── api.js      # API client
│   │   ├── views/      # Page views
│   │   └── components/ # Reusable UI components
│   └── css/            # Styling
├── install.sh          # Automated installer
├── start.sh            # Pretty server starter
├── verify.sh           # System verification
└── package.json        # Dependencies
```

## 🎨 Customization

### Change Colors
Edit `public/css/theme.css`:
```css
:root {
  --primary: #ff6b00;      /* Orange */
  --bg-primary: #0a0a0f;   /* Dark background */
  /* ... more variables */
}
```

### Add OIDC Providers
Use the Admin Panel (`/admin`):
1. Go to "OIDC Provider" tab
2. Add provider name, issuer, client ID, client secret
3. (Optional) Add explicit auth/token/userinfo URLs
4. Click save

### Deploy to Production

```bash
# Set proper environment variables
export PORT=80
export HOST=0.0.0.0
export BASE_URL=https://mail.example.com
export SESSION_SECRET=$(openssl rand -hex 32)
export SETUP_KEY=$(openssl rand -hex 8)

# Run in production mode
npm start
```

**Note:** Use a reverse proxy (nginx, caddy) for HTTPS and proper security.

## 🔌 API Endpoints

- `GET /auth/providers` — List active OIDC providers
- `GET /auth/login/:providerId` — Initiate OIDC login
- `GET /auth/callback/:providerId` — OIDC callback handler
- `POST /api/setup` — Initial OIDC provider setup (needs SETUP_KEY)
- `GET /api/me` — Current user info
- `GET /api/accounts` — List email accounts
- `POST /api/accounts` — Add email account
- `GET /api/folders/:accountId` — List folders
- `GET /api/messages/:accountId/:folder` — List messages
- `GET /api/message/:accountId/:uid/:folder` — Get full message
- `POST /api/send/:accountId` — Send email
- `POST /api/reply/:accountId` — Reply to message

## 🐛 Troubleshooting

### Port already in use
```bash
./install.sh  # Auto-finds next free port
# Or manually:
PORT=3001 npm run dev
```

### Node.js not found
```bash
./install.sh  # Auto-installs Node.js
# Or manually: https://nodejs.org
```

### Dependencies missing
```bash
npm install
```

### Check logs
```bash
cat .install.log  # Installation log
# Server logs appear in terminal
```

## 📝 License

MIT — Feel free to use, modify, and redistribute.

## 🤝 Contributing

Pull requests welcome! Please ensure:
- Code follows existing style
- Features are tested
- No breaking changes to API

---

**Made with ❤️ for modern email.**
