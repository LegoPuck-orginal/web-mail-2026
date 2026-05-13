require('dotenv').config();

const express = require('express');
const session = require('express-session');
const SQLiteStore = require('connect-sqlite3')(session);
const helmet = require('helmet');
const cors = require('cors');
const path = require('path');
const fs = require('fs');

const { passport, registerOIDCStrategies, setupAuthRoutes } = require('./auth');
const { errorHandler } = require('./middleware');
const { closeAll: closeImapConnections } = require('./imap');

const app = express();
const PORT = process.env.PORT || 3000;
const HOST = process.env.HOST || 'localhost';

// Ensure data directory exists
const dataDir = path.join(__dirname, '..', 'data');
if (!fs.existsSync(dataDir)) {
  fs.mkdirSync(dataDir, { recursive: true });
}

// ─── Middleware ───────────────────────────────────────────────────────────────

app.use(helmet({
  contentSecurityPolicy: {
    useDefaults: false,
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'"],
      scriptSrcAttr: ["'unsafe-inline'"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://fonts.googleapis.com"],
      fontSrc: ["'self'", "https://fonts.gstatic.com"],
      imgSrc: ["'self'", "data:", "blob:", "https:", "http:"],
      connectSrc: ["'self'"],
      frameSrc: ["'self'"],
      childSrc: ["'self'"],
      objectSrc: ["'none'"],
      baseUri: ["'self'"]
    }
  },
  crossOriginEmbedderPolicy: false
}));

app.use(cors({
  origin: process.env.BASE_URL || `http://localhost:${PORT}`,
  credentials: true
}));

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// ─── Sessions ────────────────────────────────────────────────────────────────

app.use(session({
  store: new SQLiteStore({
    dir: dataDir,
    db: 'sessions.db'
  }),
  secret: process.env.SESSION_SECRET || 'change-me-please',
  resave: false,
  saveUninitialized: false,
  cookie: {
    secure: false, // Set to true if using HTTPS
    httpOnly: true,
    maxAge: 7 * 24 * 60 * 60 * 1000, // 7 days
    sameSite: 'lax'
  }
}));

// ─── Passport ────────────────────────────────────────────────────────────────

app.use(passport.initialize());
app.use(passport.session());

// Register OIDC strategies from database
let oidcProviderCount = 0;
try {
  const providers = registerOIDCStrategies();
  oidcProviderCount = providers.length;
  console.log(`Registered ${oidcProviderCount} OIDC provider(s)`);
} catch (err) {
  console.log('Error registering OIDC providers:', err.message);
}

// ─── Auth Routes ─────────────────────────────────────────────────────────────

setupAuthRoutes(app);

// ─── Health Endpoint ─────────────────────────────────────────────────────────

app.get('/api/health', (req, res) => {
  res.json({ ok: true, uptime: process.uptime(), version: require('../package.json').version });
});

// ─── API Routes ──────────────────────────────────────────────────────────────

app.use('/api/admin', require('./routes/admin'));
app.use('/api/accounts', require('./routes/accounts'));
app.use('/api/mail', require('./routes/mail'));
app.use('/api/labels', require('./routes/labels'));
app.use('/api/contacts', require('./routes/contacts'));
app.use('/api/filters', require('./routes/filters'));
app.use('/api/scheduled', require('./routes/scheduled'));

// ─── Static Files ────────────────────────────────────────────────────────────

app.use(express.static(path.join(__dirname, '..', 'public')));

// SPA fallback
app.get('*', (req, res) => {
  if (req.path.startsWith('/api/') || req.path.startsWith('/auth/')) {
    return res.status(404).json({ error: 'Not found' });
  }
  res.sendFile(path.join(__dirname, '..', 'public', 'index.html'));
});

// ─── Error Handler ───────────────────────────────────────────────────────────

app.use(errorHandler);

// ─── Start Server ────────────────────────────────────────────────────────────

const server = app.listen(PORT, HOST, () => {
  console.log('');
  console.log('  ╔══════════════════════════════════════════╗');
  console.log('  ║                                          ║');
  console.log('  ║   ◆ NeoMail — Web Mail Client            ║');
  console.log(`  ║   → http://${HOST}:${PORT}                 ║`);
  console.log('  ║                                          ║');
  console.log('  ╚══════════════════════════════════════════╝');
  console.log('');

  if (oidcProviderCount === 0) {
    console.log('  \x1b[33m⚠ SERVER NOT CONFIGURED YET ⚠\x1b[0m');
    console.log('  There are no OpenID Connect providers configured.');
    console.log('  Please open the web client and click on "Ersteinrichtung (Setup)".');
    if (process.env.SETUP_KEY) {
      console.log('  You will need the following Setup Key to proceed:');
      console.log(`  \x1b[1;36m${process.env.SETUP_KEY}\x1b[0m`);
    } else {
      console.log('  \x1b[31mError: SETUP_KEY is missing in your .env file!\x1b[0m');
    }
    console.log('');
  }
});

// ─── Graceful Shutdown ───────────────────────────────────────────────────────

process.on('SIGINT', async () => {
  console.log('\nShutting down gracefully...');
  await closeImapConnections();
  server.close(() => {
    process.exit(0);
  });
});

process.on('SIGTERM', async () => {
  await closeImapConnections();
  server.close(() => {
    process.exit(0);
  });
});
