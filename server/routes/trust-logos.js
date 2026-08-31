const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET / — active logos
router.get('/', async (req, res) => {
  try {
    const [data] = await pool.query('SELECT * FROM trust_logos WHERE is_active=1 ORDER BY sort_order');
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /all — all logos
router.get('/all', async (req, res) => {
  try {
    const [data] = await pool.query('SELECT * FROM trust_logos ORDER BY sort_order');
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /:id
router.get('/:id', async (req, res) => {
  try {
    const [[row]] = await pool.query('SELECT * FROM trust_logos WHERE id=?', [req.params.id]);
    if (!row) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: row });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /
router.post('/', async (req, res) => {
  try {
    const { name, image, sort_order, is_active } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'name is required' });
    const [result] = await pool.query(
      'INSERT INTO trust_logos (name,image,sort_order,is_active) VALUES (?,?,?,?)',
      [name, image || '', sort_order || 0, is_active !== undefined ? is_active : 1]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /:id
router.put('/:id', async (req, res) => {
  try {
    const { name, image, sort_order, is_active } = req.body;
    await pool.query(
      'UPDATE trust_logos SET name=?,image=?,sort_order=?,is_active=? WHERE id=?',
      [name, image || '', sort_order || 0, is_active !== undefined ? is_active : 1, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /:id
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM trust_logos WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
