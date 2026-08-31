const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET / — full nav tree for menu builder (all items, including hidden)
router.get('/', async (_req, res) => {
  try {
    const [cats]   = await pool.query('SELECT id, name, slug, sort_order, show_in_nav FROM categories WHERE is_active=1 ORDER BY sort_order, name');
    const [subcats] = await pool.query('SELECT id, name, slug, category_id, sort_order, show_in_nav FROM subcategories WHERE is_active=1 ORDER BY category_id, sort_order, name');
    const [svcs]   = await pool.query('SELECT id, name, slug, category_id, subcategory_id, sort_order, show_in_nav FROM services WHERE is_active=1 ORDER BY sort_order, name LIMIT 500');

    subcats.forEach(sub => { sub.services = svcs.filter(s => s.subcategory_id === sub.id); });
    cats.forEach(cat => {
      cat.subcats   = subcats.filter(s => s.category_id === cat.id);
      cat.services  = svcs.filter(s => s.category_id === cat.id && !s.subcategory_id);
    });

    res.json({ success: true, data: cats });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /save — bulk update sort_order + show_in_nav for categories, subcats, services
router.post('/save', async (req, res) => {
  const { categories = [], subcategories = [], services = [] } = req.body;
  try {
    for (const { id, sort_order, show_in_nav } of categories) {
      await pool.query('UPDATE categories SET sort_order=?, show_in_nav=? WHERE id=?', [sort_order, show_in_nav, id]);
    }
    for (const { id, sort_order, show_in_nav } of subcategories) {
      await pool.query('UPDATE subcategories SET sort_order=?, show_in_nav=? WHERE id=?', [sort_order, show_in_nav, id]);
    }
    for (const { id, sort_order, show_in_nav } of services) {
      await pool.query('UPDATE services SET sort_order=?, show_in_nav=? WHERE id=?', [sort_order, show_in_nav, id]);
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
