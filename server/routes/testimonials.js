const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/testimonials — active only (public)
router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM testimonials WHERE is_active=1 ORDER BY id');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/testimonials/all — all (admin)
router.get('/all', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM testimonials ORDER BY id');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/testimonials/:id
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM testimonials WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/testimonials
router.post('/', async (req, res) => {
  const { name, role, company, review, rating, initials, color, is_active } = req.body;
  if (!name || !review) return res.status(400).json({ success: false, message: 'name and review are required' });
  const autoInitials = initials || name.split(' ').map(w => w[0]).join('').toUpperCase().slice(0, 3);
  try {
    const [result] = await pool.query(
      'INSERT INTO testimonials (name,role,company,review,rating,initials,color,is_active) VALUES (?,?,?,?,?,?,?,?)',
      [name, role || '', company || '', review, rating || 5, autoInitials, color || '#1a3c8f', is_active !== undefined ? is_active : 1]
    );
    const [rows] = await pool.query('SELECT * FROM testimonials WHERE id=?', [result.insertId]);
    res.status(201).json({ success: true, data: rows[0], message: 'Testimonial added' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/testimonials/:id
router.put('/:id', async (req, res) => {
  const { name, role, company, review, rating, initials, color, is_active } = req.body;
  try {
    const [exist] = await pool.query('SELECT id FROM testimonials WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    await pool.query(
      `UPDATE testimonials SET
         name      = COALESCE(?, name),
         role      = COALESCE(?, role),
         company   = COALESCE(?, company),
         review    = COALESCE(?, review),
         rating    = COALESCE(?, rating),
         initials  = COALESCE(?, initials),
         color     = COALESCE(?, color),
         is_active = COALESCE(?, is_active)
       WHERE id = ?`,
      [name, role, company, review, rating, initials, color, is_active, req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM testimonials WHERE id=?', [req.params.id]);
    res.json({ success: true, data: rows[0], message: 'Testimonial updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/testimonials/:id
router.delete('/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT id FROM testimonials WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    await pool.query('DELETE FROM testimonials WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Testimonial deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
