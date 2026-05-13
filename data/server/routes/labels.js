const express = require('express');
const router = express.Router();
const db = require('../db');
const { requireAuth } = require('../middleware');

router.use(requireAuth);

// List labels for current user
router.get('/', (req, res) => {
  const labels = db.prepare('SELECT * FROM labels WHERE user_id = ? ORDER BY name').all(req.user.id);
  res.json(labels);
});

// Create label
router.post('/', (req, res) => {
  const { name, color } = req.body;
  if (!name) return res.status(400).json({ error: 'name is required' });

  try {
    const result = db.prepare('INSERT INTO labels (user_id, name, color) VALUES (?, ?, ?)').run(
      req.user.id, name, color || '#ff6b00'
    );
    res.json({ success: true, id: result.lastInsertRowid });
  } catch (err) {
    res.status(500).json({ error: err.message });
  }
});

// Update label
router.put('/:id', (req, res) => {
  const { name, color } = req.body;
  const existing = db.prepare('SELECT * FROM labels WHERE id = ? AND user_id = ?').get(req.params.id, req.user.id);
  if (!existing) return res.status(404).json({ error: 'Label not found' });

  db.prepare('UPDATE labels SET name = ?, color = ? WHERE id = ?').run(
    name || existing.name, color || existing.color, req.params.id
  );
  res.json({ success: true });
});

// Delete label
router.delete('/:id', (req, res) => {
  const result = db.prepare('DELETE FROM labels WHERE id = ? AND user_id = ?').run(req.params.id, req.user.id);
  if (result.changes === 0) return res.status(404).json({ error: 'Label not found' });
  res.json({ success: true });
});

module.exports = router;
