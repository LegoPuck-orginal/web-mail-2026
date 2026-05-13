const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware');
const imap = require('../imap');

router.use(requireAuth);

router.get('/', (req, res) => {
  const rows = db.prepare(`
    SELECT * FROM filters WHERE user_id = ? ORDER BY priority ASC, id ASC
  `).all(req.user.id);
  res.json(rows.map(r => ({
    ...r,
    conditions: safeJson(r.conditions, []),
    actions: safeJson(r.actions, [])
  })));
});

router.post('/', (req, res) => {
  const { name, account_id, enabled, match_type, conditions, actions, priority } = req.body;
  if (!name) return res.status(400).json({ error: 'name required' });
  if (!Array.isArray(conditions)) return res.status(400).json({ error: 'conditions array required' });
  if (!Array.isArray(actions)) return res.status(400).json({ error: 'actions array required' });

  const r = db.prepare(`
    INSERT INTO filters (user_id, account_id, name, enabled, match_type, conditions, actions, priority)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `).run(
    req.user.id, account_id || null, name, enabled === false ? 0 : 1,
    match_type === 'any' ? 'any' : 'all',
    JSON.stringify(conditions), JSON.stringify(actions),
    parseInt(priority) || 0
  );
  res.json({ id: r.lastInsertRowid });
});

router.put('/:id(\\d+)', (req, res) => {
  const id = parseInt(req.params.id);
  const existing = db.prepare('SELECT * FROM filters WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const { name, account_id, enabled, match_type, conditions, actions, priority } = req.body;
  db.prepare(`
    UPDATE filters SET
      name = ?, account_id = ?, enabled = ?, match_type = ?,
      conditions = ?, actions = ?, priority = ?
    WHERE id = ? AND user_id = ?
  `).run(
    name ?? existing.name,
    account_id ?? existing.account_id,
    enabled === undefined ? existing.enabled : (enabled ? 1 : 0),
    (match_type === 'any' || match_type === 'all') ? match_type : existing.match_type,
    conditions ? JSON.stringify(conditions) : existing.conditions,
    actions ? JSON.stringify(actions) : existing.actions,
    priority === undefined ? existing.priority : parseInt(priority),
    id, req.user.id
  );
  res.json({ success: true });
});

router.delete('/:id(\\d+)', (req, res) => {
  const r = db.prepare('DELETE FROM filters WHERE id = ? AND user_id = ?').run(parseInt(req.params.id), req.user.id);
  res.json({ success: r.changes > 0 });
});

// Apply filters to a specific INBOX (manual run)
router.post('/run/:accountId(\\d+)', async (req, res) => {
  const account = db.prepare('SELECT * FROM email_accounts WHERE id = ? AND user_id = ?')
    .get(parseInt(req.params.accountId), req.user.id);
  if (!account) return res.status(404).json({ error: 'Account not found' });

  const folder = req.body.folder || 'INBOX';
  const filters = db.prepare(`
    SELECT * FROM filters WHERE user_id = ? AND enabled = 1
      AND (account_id IS NULL OR account_id = ?)
    ORDER BY priority ASC, id ASC
  `).all(req.user.id, account.id).map(r => ({
    ...r,
    conditions: safeJson(r.conditions, []),
    actions: safeJson(r.actions, [])
  }));

  if (filters.length === 0) return res.json({ applied: 0 });

  try {
    const { messages } = await imap.fetchMessages(account, folder, { page: 1, pageSize: 100 });
    let applied = 0;
    for (const msg of messages) {
      for (const f of filters) {
        if (matches(msg, f)) {
          await runActions(account, folder, msg.uid, f.actions);
          applied++;
          break;
        }
      }
    }
    res.json({ applied });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

function safeJson(s, fallback) {
  try { return JSON.parse(s); } catch (e) { return fallback; }
}

function matches(msg, filter) {
  const env = msg.envelope || {};
  const checks = filter.conditions.map((c) => {
    const val = String(c.value || '').toLowerCase();
    if (!val) return true;
    if (c.field === 'from') {
      return (env.from || []).some(a => `${a.name || ''} ${a.address || ''}`.toLowerCase().includes(val));
    }
    if (c.field === 'to') {
      return (env.to || []).some(a => `${a.name || ''} ${a.address || ''}`.toLowerCase().includes(val));
    }
    if (c.field === 'subject') {
      return String(env.subject || '').toLowerCase().includes(val);
    }
    return false;
  });
  return filter.match_type === 'any' ? checks.some(Boolean) : checks.every(Boolean);
}

async function runActions(account, folder, uid, actions) {
  for (const a of actions) {
    if (a.type === 'move' && a.target) {
      await imap.moveMessage(account, folder, uid, a.target);
    } else if (a.type === 'flag') {
      await imap.setFlags(account, folder, uid, [a.flag || '\\Flagged'], 'add');
    } else if (a.type === 'markRead') {
      await imap.setFlags(account, folder, uid, ['\\Seen'], 'add');
    } else if (a.type === 'delete') {
      await imap.deleteMessage(account, folder, uid);
    }
  }
}

module.exports = router;
