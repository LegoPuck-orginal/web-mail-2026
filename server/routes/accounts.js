const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware');
const { encrypt, decrypt } = require('../crypto');
const imap = require('../imap');
const smtp = require('../smtp');

router.use(requireAuth);

// List all email accounts for current user
router.get('/', (req, res) => {
  const accounts = db.prepare(
    'SELECT id, name, email, imap_host, imap_port, imap_tls, smtp_host, smtp_port, smtp_tls, username, is_default, signature, signature_html, created_at FROM email_accounts WHERE user_id = ?'
  ).all(req.user.id);
  res.json(accounts);
});

// Auto-Discover settings via Mozilla ISPDB (must come BEFORE /:id)
router.get('/discover', async (req, res) => {
  const email = req.query.email;
  if (!email || !email.includes('@')) {
    return res.status(400).json({ error: 'Invalid email' });
  }

  const domain = email.split('@')[1].toLowerCase();

  // IMAP 993 and SMTP 465 use implicit TLS; 143/587 use STARTTLS (handled by client when secure=false)
  const tlsForPort = (port, protocol) => {
    if (protocol === 'imap') return port === 993 ? 1 : 0;
    return port === 465 ? 1 : 0;
  };

  const providers = {
    'gmail.com': { imap_host: 'imap.gmail.com', imap_port: 993, smtp_host: 'smtp.gmail.com', smtp_port: 465 },
    'googlemail.com': { imap_host: 'imap.gmail.com', imap_port: 993, smtp_host: 'smtp.gmail.com', smtp_port: 465 },
    'outlook.com': { imap_host: 'outlook.office365.com', imap_port: 993, smtp_host: 'smtp.office365.com', smtp_port: 587 },
    'hotmail.com': { imap_host: 'outlook.office365.com', imap_port: 993, smtp_host: 'smtp.office365.com', smtp_port: 587 },
    'live.com': { imap_host: 'outlook.office365.com', imap_port: 993, smtp_host: 'smtp.office365.com', smtp_port: 587 },
    'yahoo.com': { imap_host: 'imap.mail.yahoo.com', imap_port: 993, smtp_host: 'smtp.mail.yahoo.com', smtp_port: 465 },
    'icloud.com': { imap_host: 'imap.mail.me.com', imap_port: 993, smtp_host: 'smtp.mail.me.com', smtp_port: 587 },
    'me.com': { imap_host: 'imap.mail.me.com', imap_port: 993, smtp_host: 'smtp.mail.me.com', smtp_port: 587 },
    'posteo.de': { imap_host: 'posteo.de', imap_port: 993, smtp_host: 'posteo.de', smtp_port: 465 },
    'mailbox.org': { imap_host: 'imap.mailbox.org', imap_port: 993, smtp_host: 'smtp.mailbox.org', smtp_port: 465 },
    'gmx.de': { imap_host: 'imap.gmx.net', imap_port: 993, smtp_host: 'mail.gmx.net', smtp_port: 465 },
    'gmx.net': { imap_host: 'imap.gmx.net', imap_port: 993, smtp_host: 'mail.gmx.net', smtp_port: 465 },
    'web.de': { imap_host: 'imap.web.de', imap_port: 993, smtp_host: 'smtp.web.de', smtp_port: 465 },
    't-online.de': { imap_host: 'secureimap.t-online.de', imap_port: 993, smtp_host: 'securesmtp.t-online.de', smtp_port: 465 }
  };

  if (providers[domain]) {
    const p = providers[domain];
    return res.json({
      success: true, source: 'preset', ...p,
      imap_tls: tlsForPort(p.imap_port, 'imap'),
      smtp_tls: tlsForPort(p.smtp_port, 'smtp')
    });
  }

  try {
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    const response = await fetch(`https://autoconfig.thunderbird.net/v1.1/${domain}`, { signal: controller.signal });
    clearTimeout(timeout);

    if (response.ok) {
      const xml = await response.text();
      const extract = (regex, text) => { const m = text.match(regex); return m ? m[1] : null; };

      const imapBlock = xml.match(/<incomingServer type="imap">([\s\S]*?)<\/incomingServer>/);
      const smtpBlock = xml.match(/<outgoingServer type="smtp">([\s\S]*?)<\/outgoingServer>/);

      let imap_host = 'imap.' + domain, imap_port = 993, smtp_host = 'smtp.' + domain, smtp_port = 465;
      let imap_socket = null, smtp_socket = null;

      if (imapBlock) {
        imap_host = extract(/<hostname>(.*?)<\/hostname>/, imapBlock[1]) || imap_host;
        imap_port = parseInt(extract(/<port>(.*?)<\/port>/, imapBlock[1])) || imap_port;
        imap_socket = extract(/<socketType>(.*?)<\/socketType>/, imapBlock[1]);
      }
      if (smtpBlock) {
        smtp_host = extract(/<hostname>(.*?)<\/hostname>/, smtpBlock[1]) || smtp_host;
        smtp_port = parseInt(extract(/<port>(.*?)<\/port>/, smtpBlock[1])) || smtp_port;
        smtp_socket = extract(/<socketType>(.*?)<\/socketType>/, smtpBlock[1]);
      }

      // socketType SSL = implicit TLS; STARTTLS / plain = no implicit TLS
      const imap_tls = imap_socket ? (imap_socket === 'SSL' ? 1 : 0) : tlsForPort(imap_port, 'imap');
      const smtp_tls = smtp_socket ? (smtp_socket === 'SSL' ? 1 : 0) : tlsForPort(smtp_port, 'smtp');

      return res.json({ success: true, source: 'ispdb', imap_host, imap_port, imap_tls, smtp_host, smtp_port, smtp_tls });
    }
  } catch (err) {
    console.log(`ISPDB lookup failed for ${domain}:`, err.message);
  }

  res.json({
    success: true, source: 'guess',
    imap_host: `imap.${domain}`, imap_port: 993, imap_tls: 1,
    smtp_host: `smtp.${domain}`, smtp_port: 465, smtp_tls: 1
  });
});

// Test connection with raw credentials (must come BEFORE /:id)
router.post('/test-connection', async (req, res) => {
  const { imap_host, imap_port, imap_tls, smtp_host, smtp_port, smtp_tls, username, password } = req.body;

  if (!imap_host || !smtp_host || !username || !password) {
    return res.status(400).json({ error: 'imap_host, smtp_host, username, and password are required' });
  }

  try {
    const [imapResult, smtpResult] = await Promise.all([
      imap.testConnection({
        imap_host, imap_port: imap_port || 993,
        imap_tls: imap_tls !== undefined ? imap_tls : true,
        username, password
      }),
      smtp.testConnection({
        smtp_host, smtp_port: smtp_port || 465,
        smtp_tls: smtp_tls !== undefined ? smtp_tls : true,
        username, password
      })
    ]);
    res.json({ imap: imapResult, smtp: smtpResult });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Get single account
router.get('/:id(\\d+)', (req, res) => {
  const account = db.prepare(
    'SELECT id, name, email, imap_host, imap_port, imap_tls, smtp_host, smtp_port, smtp_tls, username, is_default, signature, signature_html, created_at FROM email_accounts WHERE id = ? AND user_id = ?'
  ).get(req.params.id, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });
  res.json(account);
});

// Update signature only
router.put('/:id(\\d+)/signature', (req, res) => {
  const id = parseInt(req.params.id);
  const acc = db.prepare('SELECT id FROM email_accounts WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!acc) return res.status(404).json({ error: 'Account not found' });
  const { signature, signature_html } = req.body;
  db.prepare('UPDATE email_accounts SET signature = ?, signature_html = ? WHERE id = ? AND user_id = ?')
    .run(signature ?? null, signature_html ?? null, id, req.user.id);
  res.json({ success: true });
});

// Create new email account
router.post('/', async (req, res) => {
  const { name, email, imap_host, imap_port, imap_tls, smtp_host, smtp_port, smtp_tls, username, password, is_default } = req.body;

  if (!name || !email || !imap_host || !smtp_host || !username || !password) {
    return res.status(400).json({ error: 'name, email, imap_host, smtp_host, username, and password are required' });
  }

  try {
    // Test connections in parallel before saving
    const [imapResult, smtpResult] = await Promise.all([
      imap.testConnection({
        imap_host,
        imap_port: imap_port || 993,
        imap_tls: imap_tls !== undefined ? imap_tls : true,
        username, password
      }),
      smtp.testConnection({
        smtp_host,
        smtp_port: smtp_port || 465,
        smtp_tls: smtp_tls !== undefined ? smtp_tls : true,
        username, password
      })
    ]);

    if (!imapResult.success || !smtpResult.success) {
      return res.status(400).json({ 
        error: 'Verbindungstest fehlgeschlagen',
        details: { imap: imapResult, smtp: smtpResult }
      });
    }

    const encryptedPassword = encrypt(password);

    // If this is the default account, unset other defaults
    if (is_default) {
      db.prepare('UPDATE email_accounts SET is_default = 0 WHERE user_id = ?').run(req.user.id);
    }

    // If this is the first account, make it default
    const accountCount = db.prepare('SELECT COUNT(*) as count FROM email_accounts WHERE user_id = ?').get(req.user.id).count;

    const result = db.prepare(`
      INSERT INTO email_accounts (user_id, name, email, imap_host, imap_port, imap_tls, smtp_host, smtp_port, smtp_tls, username, password_encrypted, is_default)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `).run(
      req.user.id, name, email, imap_host,
      imap_port || 993, imap_tls !== undefined ? (imap_tls ? 1 : 0) : 1,
      smtp_host, smtp_port || 465, smtp_tls !== undefined ? (smtp_tls ? 1 : 0) : 1,
      username, encryptedPassword,
      (is_default || accountCount === 0) ? 1 : 0
    );

    res.json({ success: true, id: result.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update email account
router.put('/:id(\\d+)', async (req, res) => {
  const existing = db.prepare('SELECT * FROM email_accounts WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Account not found' });

  const { name, email, imap_host, imap_port, imap_tls, smtp_host, smtp_port, smtp_tls, username, password, is_default } = req.body;

  try {
    let encryptedPassword = existing.password_encrypted;
    if (password) {
      encryptedPassword = encrypt(password);
    }

    if (is_default) {
      db.prepare('UPDATE email_accounts SET is_default = 0 WHERE user_id = ?').run(req.user.id);
    }

    db.prepare(`
      UPDATE email_accounts 
      SET name = ?, email = ?, imap_host = ?, imap_port = ?, imap_tls = ?,
          smtp_host = ?, smtp_port = ?, smtp_tls = ?, username = ?, 
          password_encrypted = ?, is_default = ?
      WHERE id = ? AND user_id = ?
    `).run(
      name || existing.name,
      email || existing.email,
      imap_host || existing.imap_host,
      imap_port || existing.imap_port,
      imap_tls !== undefined ? (imap_tls ? 1 : 0) : existing.imap_tls,
      smtp_host || existing.smtp_host,
      smtp_port || existing.smtp_port,
      smtp_tls !== undefined ? (smtp_tls ? 1 : 0) : existing.smtp_tls,
      username || existing.username,
      encryptedPassword,
      is_default !== undefined ? (is_default ? 1 : 0) : existing.is_default,
      req.params.id, req.user.id
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Delete email account
router.delete('/:id(\\d+)', (req, res) => {
  const result = db.prepare('DELETE FROM email_accounts WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Account not found' });
  res.json({ success: true });
});

// Test connection for an account
router.post('/:id(\\d+)/test', async (req, res) => {
  const account = db.prepare('SELECT * FROM email_accounts WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  try {
    const password = decrypt(account.password_encrypted);

    const [imapResult, smtpResult] = await Promise.all([
      imap.testConnection({
        imap_host: account.imap_host, imap_port: account.imap_port,
        imap_tls: account.imap_tls, username: account.username, password
      }),
      smtp.testConnection({
        smtp_host: account.smtp_host, smtp_port: account.smtp_port,
        smtp_tls: account.smtp_tls, username: account.username, password
      })
    ]);

    res.json({ imap: imapResult, smtp: smtpResult });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

module.exports = router;
