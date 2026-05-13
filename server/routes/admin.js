const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAdmin } = require('../middleware');
const { registerOIDCStrategies } = require('../auth');

// All admin routes require admin role
router.use(requireAdmin);

// ─── OIDC Provider Management ────────────────────────────────────────────────

// List all OIDC providers
router.get('/oidc-providers', (req, res) => {
  const providers = db.prepare('SELECT id, name, issuer, client_id, authorization_url, token_url, userinfo_url, scopes, is_active, created_at FROM oidc_providers').all();
  res.json(providers);
});

// Get single provider
router.get('/oidc-providers/:id', (req, res) => {
  const provider = db.prepare('SELECT id, name, issuer, client_id, authorization_url, token_url, userinfo_url, scopes, is_active, created_at FROM oidc_providers WHERE id = ?').get(req.params.id);
  if (!provider) return res.status(404).json({ error: 'Provider not found' });
  res.json(provider);
});

// Create new provider
router.post('/oidc-providers', (req, res) => {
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

// Update provider
router.put('/oidc-providers/:id', (req, res) => {
  const { name, issuer, client_id, client_secret, authorization_url, token_url, userinfo_url, scopes, is_active } = req.body;

  const existing = db.prepare('SELECT * FROM oidc_providers WHERE id = ?').get(req.params.id);
  if (!existing) return res.status(404).json({ error: 'Provider not found' });

  try {
    db.prepare(`
      UPDATE oidc_providers 
      SET name = ?, issuer = ?, client_id = ?, client_secret = ?, 
          authorization_url = ?, token_url = ?, userinfo_url = ?, 
          scopes = ?, is_active = ?
      WHERE id = ?
    `).run(
      name || existing.name,
      issuer || existing.issuer,
      client_id || existing.client_id,
      client_secret || existing.client_secret,
      authorization_url !== undefined ? authorization_url : existing.authorization_url,
      token_url !== undefined ? token_url : existing.token_url,
      userinfo_url !== undefined ? userinfo_url : existing.userinfo_url,
      scopes || existing.scopes,
      is_active !== undefined ? (is_active ? 1 : 0) : existing.is_active,
      req.params.id
    );

    registerOIDCStrategies();
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete provider
router.delete('/oidc-providers/:id', (req, res) => {
  const result = db.prepare('DELETE FROM oidc_providers WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Provider not found' });
  registerOIDCStrategies();
  res.json({ success: true });
});

// ─── User Management ─────────────────────────────────────────────────────────

// List all users
router.get('/users', (req, res) => {
  const users = db.prepare('SELECT id, email, display_name, role, created_at, last_login FROM users').all();
  res.json(users);
});

// Update user role
router.put('/users/:id/role', (req, res) => {
  const { role } = req.body;
  if (!role || !['admin', 'user'].includes(role)) {
    return res.status(400).json({ error: 'role must be "admin" or "user"' });
  }

  // Prevent removing own admin role
  if (parseInt(req.params.id) === req.user.id && role !== 'admin') {
    return res.status(400).json({ error: 'Cannot remove your own admin role' });
  }

  const result = db.prepare('UPDATE users SET role = ? WHERE id = ?').run(role, req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ success: true });
});

// Delete user
router.delete('/users/:id', (req, res) => {
  if (parseInt(req.params.id) === req.user.id) {
    return res.status(400).json({ error: 'Cannot delete yourself' });
  }
  const result = db.prepare('DELETE FROM users WHERE id = ?').run(req.params.id);
  if (result.changes === 0) return res.status(404).json({ error: 'User not found' });
  res.json({ success: true });
});

module.exports = router;
