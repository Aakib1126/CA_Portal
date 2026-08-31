const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/pricing — active plans (public)
router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM pricing_plans WHERE is_active=1 ORDER BY sort_order');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/pricing/all — all plans (admin)
router.get('/all', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM pricing_plans ORDER BY sort_order, id');
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/pricing/:id
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM pricing_plans WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/pricing
router.post('/', async (req, res) => {
  const { name, price, period, features, is_popular, sort_order, is_active } = req.body;
  if (!name || price === undefined) return res.status(400).json({ success: false, message: 'name and price are required' });
  const featuresJson = Array.isArray(features) ? JSON.stringify(features) : (features || '[]');
  try {
    const [result] = await pool.query(
      'INSERT INTO pricing_plans (name,price,period,features,is_popular,sort_order,is_active) VALUES (?,?,?,?,?,?,?)',
      [name, price, period || 'year', featuresJson, is_popular || 0, sort_order || 0, is_active !== undefined ? is_active : 1]
    );
    const [rows] = await pool.query('SELECT * FROM pricing_plans WHERE id=?', [result.insertId]);
    res.status(201).json({ success: true, data: rows[0], message: 'Plan created' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/pricing/:id
router.put('/:id', async (req, res) => {
  const { name, price, period, features, is_popular, sort_order, is_active } = req.body;
  try {
    const [exist] = await pool.query('SELECT id FROM pricing_plans WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    const featuresJson = features !== undefined
      ? (Array.isArray(features) ? JSON.stringify(features) : features)
      : undefined;
    await pool.query(
      `UPDATE pricing_plans SET
         name       = COALESCE(?, name),
         price      = COALESCE(?, price),
         period     = COALESCE(?, period),
         features   = COALESCE(?, features),
         is_popular = COALESCE(?, is_popular),
         sort_order = COALESCE(?, sort_order),
         is_active  = COALESCE(?, is_active)
       WHERE id = ?`,
      [name, price, period, featuresJson, is_popular, sort_order, is_active, req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM pricing_plans WHERE id=?', [req.params.id]);
    res.json({ success: true, data: rows[0], message: 'Plan updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/pricing/:id
router.delete('/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT id FROM pricing_plans WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    await pool.query('DELETE FROM pricing_plans WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Plan deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
