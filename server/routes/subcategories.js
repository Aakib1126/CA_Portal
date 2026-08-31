const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET / — active subcategories, optional ?category_id=X
router.get('/', async (req, res) => {
  try {
    let sql = 'SELECT * FROM subcategories WHERE is_active=1';
    const params = [];
    if (req.query.category_id) {
      sql += ' AND category_id=?';
      params.push(req.query.category_id);
    }
    sql += ' ORDER BY category_id, sort_order';
    const [data] = await pool.query(sql, params);
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /all — all subcategories joined with category name
router.get('/all', async (req, res) => {
  try {
    const [data] = await pool.query(
      `SELECT sc.*, c.name AS category_name
       FROM subcategories sc
       LEFT JOIN categories c ON sc.category_id = c.id
       ORDER BY sc.category_id, sc.sort_order`
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST / — create subcategory
router.post('/', async (req, res) => {
  try {
    let { category_id, name, slug, icon, sort_order, is_active } = req.body;
    if (!category_id || !name) {
      return res.status(400).json({ success: false, message: 'category_id and name are required' });
    }
    if (!slug) {
      slug = name.toLowerCase().replace(/[^a-z0-9\s-]/g, '').trim().replace(/\s+/g, '-').replace(/-+/g, '-')
        + '-' + Date.now();
    }
    const [result] = await pool.query(
      'INSERT INTO subcategories (category_id,name,slug,icon,sort_order,is_active) VALUES (?,?,?,?,?,?)',
      [category_id, name, slug, icon || 'fas fa-folder', sort_order || 0, is_active !== undefined ? is_active : 1]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /:id — update subcategory
router.put('/:id', async (req, res) => {
  try {
    const { category_id, name, slug, icon, sort_order, is_active } = req.body;
    await pool.query(
      'UPDATE subcategories SET category_id=?,name=?,slug=?,icon=?,sort_order=?,is_active=? WHERE id=?',
      [category_id, name, slug, icon || 'fas fa-folder', sort_order || 0,
       is_active !== undefined ? is_active : 1, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /:id
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM subcategories WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
