const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/lawyers — active only (public)
router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM lawyers WHERE is_active=1 ORDER BY sort_order, id');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/lawyers/all — all (admin)
router.get('/all', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM lawyers ORDER BY sort_order, id');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/lawyers/:id
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM lawyers WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/lawyers
router.post('/', async (req, res) => {
  const { name, designation, specialization, experience, bio, initials, color, is_active } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'name is required' });
  const autoInitials = initials || name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 4);
  try {
    const [result] = await pool.query(
      'INSERT INTO lawyers (name,designation,specialization,experience,bio,initials,color,is_active) VALUES (?,?,?,?,?,?,?,?)',
      [name, designation || '', specialization || '', experience || 0, bio || '', autoInitials, color || '#1a3c8f', is_active !== undefined ? is_active : 1]
    );
    const [rows] = await pool.query('SELECT * FROM lawyers WHERE id=?', [result.insertId]);
    res.status(201).json({ success: true, data: rows[0], message: 'Expert added' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/lawyers/:id
router.put('/:id', async (req, res) => {
  const { name, designation, specialization, experience, bio, initials, color, is_active } = req.body;
  try {
    const [exist] = await pool.query('SELECT id FROM lawyers WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    await pool.query(
      `UPDATE lawyers SET
         name           = COALESCE(?, name),
         designation    = COALESCE(?, designation),
         specialization  = COALESCE(?, specialization),
         experience     = COALESCE(?, experience),
         bio            = COALESCE(?, bio),
         initials       = COALESCE(?, initials),
         color          = COALESCE(?, color),
         is_active      = COALESCE(?, is_active)
       WHERE id = ?`,
      [name, designation, specialization, experience, bio, initials, color, is_active, req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM lawyers WHERE id=?', [req.params.id]);
    res.json({ success: true, data: rows[0], message: 'Expert updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/lawyers/:id
router.delete('/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT id FROM lawyers WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    await pool.query('DELETE FROM lawyers WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Expert deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;