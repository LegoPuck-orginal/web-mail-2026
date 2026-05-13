const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware');
const imap = require('../imap');
const smtpClient = require('../smtp');

router.use(requireAuth);

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT s.*, a.email as account_email, a.name as account_name
    FROM scheduled_mails s JOIN email_accounts a ON a.id = s.account_id
    WHERE s.user_id = ? ORDER BY s.send_at ASC
  `).all(req.user.id);
  res.json(rows);
});

router.post('/', (req, res) => {
  const { account_id, send_at, to, cc, bcc, subject, text, html, inReplyTo, references } = req.body;
  if (!account_id || !send_at || !to) {
    return res.status(400).json({ error: 'account_id, send_at, to are required' });
  }
  const acc = db.prepare('SELECT id FROM email_accounts WHERE id = ? AND user_id = ?')
    .get(parseInt(account_id), req.user.id);
  if (!acc) return res.status(404).json({ error: 'Account not found' });

  const r = db.prepare(`
    INSERT INTO scheduled_mails (
      user_id, account_id, send_at, to_addr, cc_addr, bcc_addr,
      subject, body_text, body_html, in_reply_to, msg_references
    ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, acc.id, send_at,
    to, cc || null, bcc || null,
    subject || null, text || null, html || null,
    inReplyTo || null, references || null
  );
  res.json({ id: r.lastInsertRowid });
});

router.delete('/:id(\\d+)', (req, res) => {
  const r = db.prepare(`
    UPDATE scheduled_mails SET status = 'cancelled' WHERE id = ? AND user_id = ? AND status = 'pending'
  `).run(parseInt(req.params.id), req.user.id);
  res.json({ success: r.changes > 0 });
});

// Background ticker: dispatch due mails. Started once on module load.
let _tickerStarted = false;
function startTicker() {
  if (_tickerStarted) return;
  _tickerStarted = true;
  setInterval(async () => {
    try {
      const due = db.prepare(`
        SELECT * FROM scheduled_mails WHERE status = 'pending' AND send_at <= datetime('now')
        LIMIT 10
      `).all();
      for (const row of due) {
        const account = db.prepare('SELECT * FROM email_accounts WHERE id = ?').get(row.account_id);
        if (!account) {
          db.prepare("UPDATE scheduled_mails SET status='failed', last_error='Account missing' WHERE id = ?").run(row.id);
          continue;
        }
        try {
          const result = await smtpClient.sendMail(account, {
            to: row.to_addr, cc: row.cc_addr || undefined, bcc: row.bcc_addr || undefined,
            subject: row.subject || '', text: row.body_text || undefined, html: row.body_html || undefined,
            inReplyTo: row.in_reply_to || undefined, references: row.msg_references || undefined,
            attachments: []
          });
          if (result.raw) {
            try {
              const sentFolder = await imap.getSentFolder(account);
              await imap.appendMessage(account, sentFolder, result.raw);
            } catch (e) { /* ignore */ }
          }
          db.prepare("UPDATE scheduled_mails SET status='sent', sent_at = CURRENT_TIMESTAMP WHERE id = ?").run(row.id);
        } catch (err) {
          db.prepare("UPDATE scheduled_mails SET status='failed', last_error = ? WHERE id = ?").run(err.message, row.id);
        }
      }
    } catch (e) { /* swallow ticker errors */ }
  }, 30000);
}
startTicker();

module.exports = router;
