const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET / — active items
router.get('/', async (req, res) => {
  try {
    const [data] = await pool.query('SELECT * FROM why_choose_us WHERE is_active=1 ORDER BY sort_order');
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /all — all items
router.get('/all', async (req, res) => {
  try {
    const [data] = await pool.query('SELECT * FROM why_choose_us ORDER BY sort_order');
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /:id
router.get('/:id', async (req, res) => {
  try {
    const [[row]] = await pool.query('SELECT * FROM why_choose_us WHERE id=?', [req.params.id]);
    if (!row) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: row });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /
router.post('/', async (req, res) => {
  try {
    const { icon, title, description, sort_order, is_active } = req.body;
    if (!title) return res.status(400).json({ success: false, message: 'title is required' });
    const [result] = await pool.query(
      'INSERT INTO why_choose_us (icon,title,description,sort_order,is_active) VALUES (?,?,?,?,?)',
      [icon || 'fas fa-star', title, description || '',
       sort_order || 0, is_active !== undefined ? is_active : 1]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /:id
router.put('/:id', async (req, res) => {
  try {
    const { icon, title, description, sort_order, is_active } = req.body;
    await pool.query(
      'UPDATE why_choose_us SET icon=?,title=?,description=?,sort_order=?,is_active=? WHERE id=?',
      [icon || 'fas fa-star', title, description || '',
       sort_order || 0, is_active !== undefined ? is_active : 1, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /:id
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM why_choose_us WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
