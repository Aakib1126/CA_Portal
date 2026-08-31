const express  = require('express');
const router   = express.Router();
const { pool } = require('../db/connection');

router.get('/', async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM timeline_master WHERE is_active=1 ORDER BY sort_order,id');
  res.json({ success: true, data: rows });
});

router.get('/all', async (_req, res) => {
  const [rows] = await pool.query('SELECT * FROM timeline_master ORDER BY sort_order,id');
  res.json({ success: true, data: rows });
});

router.post('/', async (req, res) => {
  const { title, description, icon, duration, sort_order } = req.body;
  if (!title) return res.status(400).json({ success: false, message: 'title is required' });
  try {
    const [r] = await pool.query(
      'INSERT INTO timeline_master (title,description,icon,duration,sort_order) VALUES (?,?,?,?,?)',
      [title, description||'', icon||'fas fa-check-circle', duration||'', sort_order||0]
    );
    const [[row]] = await pool.query('SELECT * FROM timeline_master WHERE id=?', [r.insertId]);
    res.status(201).json({ success: true, data: row });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id', async (req, res) => {
  const { title, description, icon, duration, sort_order, is_active } = req.body;
  await pool.query(
    'UPDATE timeline_master SET title=?,description=?,icon=?,duration=?,sort_order=?,is_active=? WHERE id=?',
    [title, description||'', icon||'fas fa-check-circle', duration||'', sort_order||0, is_active??1, req.params.id]
  );
  res.json({ success: true, message: 'Updated' });
});

router.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM timeline_master WHERE id=?', [req.params.id]);
  res.json({ success: true, message: 'Deleted' });
});

module.exports = router;
