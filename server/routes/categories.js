const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categories WHERE is_active=1 ORDER BY sort_order ');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/categories/all — includes inactive (admin)
router.get('/all', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM categories ORDER BY sort_order, id');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// router.post('/', async (req, res) => {
//   const { name, slug, icon, color, description } = req.body;
//   try {
//     const [r] = await pool.query(
//       'INSERT INTO categories (name,slug,icon,color,description) VALUES (?,?,?,?,?)',
//       [name, slug, icon || 'fas fa-folder', color || '#1a3c8f', description || '']
//     );
//     res.status(201).json({ success: true, id: r.insertId });
//   } catch (err) {
//     res.status(500).json({ success: false, message: err.message });
//   }
// });

router.post('/', async (req, res) => {
  const { name, slug, icon, color, description } = req.body;
  try {
    const [countResult] = await pool.query(
      "SELECT COUNT(*) AS total FROM categories WHERE is_active = 1"
    );
    const activeCount = countResult[0].total;
    const newIsActive = activeCount >= 4 ? 0 : 1;
    const [r] = await pool.query(
      `INSERT INTO categories
       (name, slug, icon, color, description, is_active)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [name, slug, icon || 'fas fa-folder', color || '#1a3c8f', description || '', newIsActive]
    );
    res.status(201).json({ success: true, id: r.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

//toggle wise category active/inactive
router.post('/toggle/:id', async (req, res) => {
  const { id } = req.params;
  const { is_active } = req.body;

  try {

    // 🔹 Count active categories
    const [countResult] = await pool.query(
      "SELECT COUNT(*) AS total FROM categories WHERE is_active = 1"
    );

    const activeCount = countResult[0].total;

    // ❌ Prevent activating more than 4
    if (is_active && activeCount >= 4) {
      return res.status(400).json({
        success: false,
        message: "Maximum 4 active categories allowed"
      });
    }

    // ✅ Update category
    await pool.query(
      "UPDATE categories SET is_active = ? WHERE id = ?",
      [is_active ? 1 : 0, id]
    );

    res.json({ success: true });

  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});


router.put('/:id', async (req, res) => {
  const { name, slug, icon, color, description, sort_order, is_active } = req.body;
  try {
    const [exist] = await pool.query('SELECT id FROM categories WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Category not found' });
    await pool.query(
      `UPDATE categories SET
         name        = COALESCE(?, name),
         slug        = COALESCE(?, slug),
         icon        = COALESCE(?, icon),
         color       = COALESCE(?, color),
         description = COALESCE(?, description),
         sort_order  = COALESCE(?, sort_order),
         is_active   = COALESCE(?, is_active)
       WHERE id = ?`,
      [name, slug, icon, color, description, sort_order, is_active, req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM categories WHERE id=?', [req.params.id]);
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM categories WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
