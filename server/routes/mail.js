const express = require('express');
const router = express.Router();
const multer = require('multer');
const db = require('../db');
const { requireAuth } = require('../middleware');
const imap = require('../imap');
const smtpClient = require('../smtp');

const upload = multer({ storage: multer.memoryStorage(), limits: { fileSize: 25 * 1024 * 1024 } });

router.use(requireAuth);

function getUserAccount(accountId, userId) {
  const id = parseInt(accountId);
  if (!Number.isFinite(id)) return null;
  return db.prepare('SELECT * FROM email_accounts WHERE id = ? AND user_id = ?').get(id, userId);
}

// ─── Folders ─────────────────────────────────────────────────────────────

router.get('/:accountId(\\d+)/folders', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  try {
    const folders = await imap.listFolders(account);
    const foldersWithStatus = await Promise.all(
      folders.map(async (f) => {
        try {
          const status = await imap.getFolderStatus(account, f.path);
          return { ...f, ...status };
        } catch (e) {
          return { ...f, total: 0, unseen: 0, recent: 0 };
        }
      })
    );
    res.json(foldersWithStatus);
  } catch (err) {
    res.status(500).json({ error: `Failed to list folders: ${err.message}` });
  }
});

router.post('/:accountId(\\d+)/folders', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const { path: folderPath } = req.body;
  if (!folderPath) return res.status(400).json({ error: 'path is required' });

  try {
    await imap.createFolder(account, folderPath);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:accountId(\\d+)/folders/:path(*)', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  try {
    await imap.deleteFolder(account, decodeURIComponent(req.params.path));
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Messages ────────────────────────────────────────────────────────────

router.get('/:accountId(\\d+)/messages', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const folder = req.query.folder || 'INBOX';
  const page = parseInt(req.query.page) || 1;
  const pageSize = Math.min(parseInt(req.query.pageSize) || 50, 100);
  const search = req.query.search || null;

  try {
    const result = await imap.fetchMessages(account, folder, { page, pageSize, search });
    res.json(result);
  } catch (err) {
    res.status(500).json({ error: `Failed to fetch messages: ${err.message}` });
  }
});

router.get('/:accountId(\\d+)/message/:uid(\\d+)', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const folder = req.query.folder || 'INBOX';
  const uid = parseInt(req.params.uid);

  try {
    const message = await imap.fetchMessage(account, folder, uid, { includeAttachments: false });
    res.json(message);
  } catch (err) {
    res.status(500).json({ error: `Failed to fetch message: ${err.message}` });
  }
});

// Download attachment (separate endpoint, not in JSON)
router.get('/:accountId(\\d+)/message/:uid(\\d+)/attachment/:index(\\d+)', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const folder = req.query.folder || 'INBOX';
  const uid = parseInt(req.params.uid);
  const index = parseInt(req.params.index);

  try {
    const att = await imap.fetchAttachment(account, folder, uid, index);
    const inline = req.query.inline === '1';
    res.setHeader('Content-Type', att.contentType || 'application/octet-stream');
    res.setHeader('Content-Disposition', `${inline ? 'inline' : 'attachment'}; filename="${encodeURIComponent(att.filename)}"`);
    res.send(att.content);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.post('/:accountId(\\d+)/send', upload.array('attachments', 10), async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const { to, cc, bcc, subject, text, html, inReplyTo, references } = req.body;
  if (!to) return res.status(400).json({ error: 'to is required' });

  try {
    const result = await smtpClient.sendMail(account, {
      to, cc, bcc, subject, text, html, inReplyTo, references,
      attachments: req.files || []
    });

    // Append to Sent folder (best-effort, don't fail send on this)
    if (result.raw) {
      (async () => {
        try {
          const sentFolder = await imap.getSentFolder(account);
          await imap.appendMessage(account, sentFolder, result.raw);
        } catch (e) {
          console.warn('Sent-folder append failed:', e.message);
        }
      })();
    }

    res.json({
      success: true,
      messageId: result.messageId,
      accepted: result.accepted,
      rejected: result.rejected
    });
  } catch (err) {
    res.status(500).json({ error: `Failed to send email: ${err.message}` });
  }
});

router.put('/:accountId(\\d+)/message/:uid(\\d+)/flags', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const folder = req.query.folder || 'INBOX';
  const uid = parseInt(req.params.uid);
  const { flags, action } = req.body;

  if (!flags || !Array.isArray(flags)) {
    return res.status(400).json({ error: 'flags must be an array' });
  }

  try {
    await imap.setFlags(account, folder, uid, flags, action || 'add');
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:accountId(\\d+)/message/:uid(\\d+)/move', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const folder = req.query.folder || 'INBOX';
  const uid = parseInt(req.params.uid);
  const { target } = req.body;

  if (!target) return res.status(400).json({ error: 'target folder is required' });

  try {
    await imap.moveMessage(account, folder, uid, target);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.delete('/:accountId(\\d+)/message/:uid(\\d+)', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const folder = req.query.folder || 'INBOX';
  const uid = parseInt(req.params.uid);

  try {
    await imap.deleteMessage(account, folder, uid);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Bulk operations ─────────────────────────────────────────────────────
router.post('/:accountId(\\d+)/bulk', async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const { uids, folder, action, target, flags } = req.body;
  if (!Array.isArray(uids) || uids.length === 0) {
    return res.status(400).json({ error: 'uids must be non-empty array' });
  }
  const folderPath = folder || 'INBOX';
  const errors = [];

  for (const uid of uids) {
    try {
      const u = parseInt(uid);
      if (action === 'delete') await imap.deleteMessage(account, folderPath, u);
      else if (action === 'move') await imap.moveMessage(account, folderPath, u, target);
      else if (action === 'flag') await imap.setFlags(account, folderPath, u, flags || ['\\Seen'], 'add');
      else if (action === 'unflag') await imap.setFlags(account, folderPath, u, flags || ['\\Seen'], 'remove');
      else if (action === 'spam') {
        const junk = await imap.getJunkFolder(account);
        await imap.moveMessage(account, folderPath, u, junk);
      }
    } catch (err) {
      errors.push({ uid, error: err.message });
    }
  }
  res.json({ success: errors.length === 0, errors });
});

// ─── Drafts (auto-save) ──────────────────────────────────────────────────
router.post('/:accountId(\\d+)/draft', upload.array('attachments', 10), async (req, res) => {
  const account = getUserAccount(req.params.accountId, req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const { to, cc, bcc, subject, text, html, inReplyTo, references, replaceUid } = req.body;

  try {
    const raw = await smtpClient.buildRawDraft(account, {
      to: to || '',
      cc, bcc, subject, text, html, inReplyTo, references,
      attachments: req.files || []
    });
    const result = await imap.appendDraft(account, raw);

    if (replaceUid) {
      const draftsFolder = result.folder;
      try { await imap.expungeMessage(account, draftsFolder, parseInt(replaceUid)); } catch (e) { /* ignore */ }
    }

    res.json({ success: true, folder: result.folder, uid: result.uid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// ─── Unified inbox (across all accounts) ─────────────────────────────────
router.get('/unified/inbox', async (req, res) => {
  const accounts = db.prepare('SELECT * FROM email_accounts WHERE user_id = ?').all(req.user.id);
  if (accounts.length === 0) return res.json({ messages: [], total: 0 });

  const pageSize = Math.min(parseInt(req.query.pageSize) || 50, 100);
  const all = [];
  const errors = [];

  await Promise.all(accounts.map(async (acc) => {
    try {
      const result = await imap.fetchMessages(acc, 'INBOX', { page: 1, pageSize });
      result.messages.forEach((m) => {
        all.push({ ...m, accountId: acc.id, accountName: acc.name, accountEmail: acc.email });
      });
    } catch (err) {
      errors.push({ accountId: acc.id, error: err.message });
    }
  }));

  all.sort((a, b) => {
    const da = a.date ? new Date(a.date).getTime() : 0;
    const db_ = b.date ? new Date(b.date).getTime() : 0;
    return db_ - da;
  });

  res.json({ messages: all.slice(0, pageSize), total: all.length, errors });
});

module.exports = router;
