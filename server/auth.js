const passport = require('passport');
const OpenIDConnectStrategy = require('passport-openidconnect');
const db = require('./db');

// Serialize user to session
passport.serializeUser((user, done) => {
  done(null, user.id);
});

// Deserialize user from session
passport.deserializeUser((id, done) => {
  try {
    const user = db.prepare('SELECT * FROM users WHERE id = ?').get(id);
    done(null, user || null);
  } catch (err) {
    done(err, null);
  }
});

/**
 * Dynamically register OIDC strategies from the database.
 * Called on server start and when providers are updated.
 */
function registerOIDCStrategies() {
  const providers = db.prepare('SELECT * FROM oidc_providers WHERE is_active = 1').all();

  providers.forEach(provider => {
    const strategyName = `oidc-${provider.id}`;

    // Unregister existing strategy with same name
    if (passport._strategies[strategyName]) {
      passport.unuse(strategyName);
    }

    const strategyOptions = {
      issuer: provider.issuer,
      clientID: provider.client_id,
      clientSecret: provider.client_secret,
      callbackURL: `${process.env.BASE_URL || 'http://localhost:3000'}/auth/callback/${provider.id}`,
      scope: (provider.scopes || 'openid profile email').split(' ')
    };

    // Only add explicit URLs if they are provided (otherwise let discovery handle it)
    if (provider.authorization_url) strategyOptions.authorizationURL = provider.authorization_url;
    if (provider.token_url) strategyOptions.tokenURL = provider.token_url;
    if (provider.userinfo_url) strategyOptions.userInfoURL = provider.userinfo_url;

    passport.use(strategyName, new OpenIDConnectStrategy(strategyOptions,
      (issuer, profile, done) => {
        try {
          const sub = profile.id;
          const email = profile.emails && profile.emails[0] ? profile.emails[0].value : null;
          const displayName = profile.displayName || email || sub;

          // Check if user exists
          let user = db.prepare('SELECT * FROM users WHERE oidc_sub = ? AND oidc_issuer = ?').get(sub, issuer);

          if (user) {
            // Update last login and info
            db.prepare(`
              UPDATE users SET last_login = CURRENT_TIMESTAMP, email = COALESCE(?, email), 
              display_name = COALESCE(?, display_name) WHERE id = ?
            `).run(email, displayName, user.id);
            user = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id);
          } else {
            // Check if this is the first user → make admin
            const userCount = db.prepare('SELECT COUNT(*) as count FROM users').get().count;
            const role = userCount === 0 ? 'admin' : 'user';

            const result = db.prepare(`
              INSERT INTO users (oidc_sub, oidc_issuer, email, display_name, role)
              VALUES (?, ?, ?, ?, ?)
            `).run(sub, issuer, email, displayName, role);

            user = db.prepare('SELECT * FROM users WHERE id = ?').get(result.lastInsertRowid);
          }

          return done(null, user);
        } catch (err) {
          return done(err);
        }
      }
    ));
  });

  return providers;
}

/**
 * Setup auth routes on the Express app
 */
function setupAuthRoutes(app) {
  // Get available OIDC providers (public endpoint for login page)
  app.get('/auth/providers', (req, res) => {
    const providers = db.prepare('SELECT id, name FROM oidc_providers WHERE is_active = 1').all();
    res.json(providers);
  });

  // Initiate login with a specific provider
  app.get('/auth/login/:providerId', (req, res, next) => {
    const providerId = req.params.providerId;
    const provider = db.prepare('SELECT id FROM oidc_providers WHERE id = ? AND is_active = 1').get(providerId);
    
    if (!provider) {
      return res.status(404).json({ error: 'Provider not found' });
    }

    passport.authenticate(`oidc-${providerId}`, {
      state: true
    })(req, res, next);
  });

  // Callback for each provider
  app.get('/auth/callback/:providerId', (req, res, next) => {
    const providerId = req.params.providerId;

    passport.authenticate(`oidc-${providerId}`, {
      failureRedirect: '/#/login?error=auth_failed'
    })(req, res, () => {
      res.redirect('/#/inbox');
    });
  });

  // Get current user info
  app.get('/auth/me', (req, res) => {
    if (req.isAuthenticated && req.isAuthenticated()) {
      res.json({ authenticated: true, user: req.user });
    } else {
      res.json({ authenticated: false });
    }
  });

  // Logout
  app.post('/auth/logout', (req, res) => {
    req.logout((err) => {
      if (err) {
        return res.status(500).json({ error: 'Logout failed' });
      }
      req.session.destroy(() => {
        res.json({ success: true });
      });
    });
  });

  // Setup endpoint (for initial OIDC provider configuration only)
  app.post('/auth/setup', (req, res) => {
    const setupKey = req.headers['x-setup-key'] || req.body.setup_key;

    if (!process.env.SETUP_KEY || setupKey !== process.env.SETUP_KEY) {
      return res.status(403).json({ error: 'Invalid setup key' });
    }

    const providerCount = db.prepare('SELECT COUNT(*) as count FROM oidc_providers').get().count;
    if (providerCount > 0) {
      return res.status(409).json({ error: 'Setup already completed. Use the admin panel to add more providers.' });
    }

    const { name, issuer, client_id, client_secret, authorization_url, token_url, userinfo_url, scopes } = req.body;
    if (!name || !issuer || !client_id || !client_secret) {
      return res.status(400).json({ error: 'name, issuer, client_id, and client_secret are required' });
    }

    try {
      const result = db.prepare(`
        INSERT INTO oidc_providers (name, issuer, client_id, client_secret, authorization_url, token_url, userinfo_url, scopes)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
      `).run(name, issuer, client_id, client_secret, authorization_url || null, token_url || null, userinfo_url || null, scopes || 'openid profile email');

      registerOIDCStrategies();
      res.json({ success: true, id: result.lastInsertRowid });
    } catch (err) {
      res.status(500).json({ error: err.message });
    }
  });
}

module.exports = { passport, registerOIDCStrategies, setupAuthRoutes };
