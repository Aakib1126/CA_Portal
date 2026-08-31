const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/legal — all pages (admin)
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM legal_pages ORDER BY id');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/legal/:slug — single page
router.get('/:slug', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM legal_pages WHERE slug=?', [req.params.slug]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Page not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/legal/:slug — update content
router.put('/:slug', async (req, res) => {
  const { title, content } = req.body;
  try {
    const [exist] = await pool.query('SELECT id FROM legal_pages WHERE slug=?', [req.params.slug]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Page not found' });
    await pool.query('UPDATE legal_pages SET title=COALESCE(?,title), content=COALESCE(?,content) WHERE slug=?',
      [title || null, content !== undefined ? content : null, req.params.slug]);
    const [rows] = await pool.query('SELECT * FROM legal_pages WHERE slug=?', [req.params.slug]);
    res.json({ success: true, data: rows[0], message: 'Page updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
