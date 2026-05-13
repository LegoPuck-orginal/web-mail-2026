const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware');

router.use(requireAuth);

function normalizeEmail(s) {
  return String(s || '').trim().toLowerCase();
}

router.get('/', (req, res) => {
  const q = (req.query.q || '').trim().toLowerCase();
  const limit = Math.min(parseInt(req.query.limit) || 500, 1000);

  let rows;
  if (q) {
    rows = db.prepare(`
      SELECT * FROM contacts
      WHERE user_id = ? AND (LOWER(email) LIKE ? OR LOWER(IFNULL(name, '')) LIKE ?)
      ORDER BY use_count DESC, name COLLATE NOCASE LIMIT ?
    `).all(req.user.id, `%${q}%`, `%${q}%`, limit);
  } else {
    rows = db.prepare(`
      SELECT * FROM contacts WHERE user_id = ?
      ORDER BY name COLLATE NOCASE NULLS LAST, email LIMIT ?
    `).all(req.user.id, limit);
  }
  res.json(rows);
});

router.post('/', (req, res) => {
  const { name, email, phone, notes } = req.body;
  const e = normalizeEmail(email);
  if (!e) return res.status(400).json({ error: 'email is required' });

  try {
    const result = db.prepare(`
      INSERT INTO contacts (user_id, name, email, phone, notes)
      VALUES (?, ?, ?, ?, ?)
      ON CONFLICT(user_id, email) DO UPDATE SET
        name = COALESCE(excluded.name, name),
        phone = COALESCE(excluded.phone, phone),
        notes = COALESCE(excluded.notes, notes)
    `).run(req.user.id, name || null, e, phone || null, notes || null);

    const row = db.prepare('SELECT * FROM contacts WHERE user_id = ? AND email = ?').get(req.user.id, e);
    res.json(row);
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

router.put('/:id(\\d+)', (req, res) => {
  const id = parseInt(req.params.id);
  const existing = db.prepare('SELECT * FROM contacts WHERE id = ? AND user_id = ?').get(id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Not found' });

  const { name, email, phone, notes } = req.body;
  const e = email ? normalizeEmail(email) : existing.email;
  db.prepare(`UPDATE contacts SET name = ?, email = ?, phone = ?, notes = ? WHERE id = ? AND user_id = ?`)
    .run(name ?? existing.name, e, phone ?? existing.phone, notes ?? existing.notes, id, req.user.id);

  res.json(db.prepare('SELECT * FROM contacts WHERE id = ?').get(id));
});

router.delete('/:id(\\d+)', (req, res) => {
  const id = parseInt(req.params.id);
  const r = db.prepare('DELETE FROM contacts WHERE id = ? AND user_id = ?').run(id, req.user.id);
  res.json({ success: r.changes > 0 });
});

router.post('/touch', (req, res) => {
  const list = Array.isArray(req.body.emails) ? req.body.emails : [];
  const upsert = db.prepare(`
    INSERT INTO contacts (user_id, name, email, use_count, last_used)
    VALUES (?, ?, ?, 1, CURRENT_TIMESTAMP)
    ON CONFLICT(user_id, email) DO UPDATE SET
      use_count = use_count + 1,
      last_used = CURRENT_TIMESTAMP,
      name = COALESCE(contacts.name, excluded.name)
  `);
  const tx = db.transaction((items) => {
    for (const it of items) {
      const e = normalizeEmail(it.email);
      if (!e) continue;
      upsert.run(req.user.id, it.name || null, e);
    }
  });
  tx(list);
  res.json({ success: true, count: list.length });
});

module.exports = router;
