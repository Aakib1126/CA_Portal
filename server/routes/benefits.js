const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM benefit_master WHERE is_active=1 ORDER BY sort_order,id');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/all', async (_req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM benefit_master ORDER BY sort_order,id');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM benefit_master WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/', async (req, res) => {
  const { icon, title, description, sort_order, is_active } = req.body;
  if (!title) return res.status(400).json({ success: false, message: 'title is required' });
  try {
    const [r] = await pool.query(
      'INSERT INTO benefit_master (icon,title,description,sort_order,is_active) VALUES (?,?,?,?,?)',
      [icon||'fas fa-check-circle', title, description||'', sort_order||0, is_active!==undefined?is_active:1]
    );
    const [rows] = await pool.query('SELECT * FROM benefit_master WHERE id=?', [r.insertId]);
    res.status(201).json({ success: true, data: rows[0], message: 'Benefit created' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/:id', async (req, res) => {
  const { icon, title, description, sort_order, is_active } = req.body;
  try {
    const [exist] = await pool.query('SELECT id FROM benefit_master WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    await pool.query(
      `UPDATE benefit_master SET icon=COALESCE(?,icon), title=COALESCE(?,title),
       description=COALESCE(?,description), sort_order=COALESCE(?,sort_order), is_active=COALESCE(?,is_active)
       WHERE id=?`,
      [icon, title, description, sort_order, is_active, req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM benefit_master WHERE id=?', [req.params.id]);
    res.json({ success: true, data: rows[0], message: 'Benefit updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.delete('/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT id FROM benefit_master WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Not found' });
    await pool.query('DELETE FROM benefit_master WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Benefit deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
