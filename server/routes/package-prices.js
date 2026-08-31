const express  = require('express');
const router   = express.Router();
const { pool } = require('../db/connection');

router.get('/', async (req, res) => {
  const { package_id, state } = req.query;
  let sql = 'SELECT * FROM package_prices WHERE 1=1';
  const params = [];
  if (package_id) { sql += ' AND package_id=?'; params.push(package_id); }
  if (state)      { sql += ' AND state_name=?';  params.push(state); }
  sql += ' ORDER BY state_name';
  const [rows] = await pool.query(sql, params);
  res.json({ success: true, data: rows });
});

router.post('/', async (req, res) => {
  const { package_id, state_name, price } = req.body;
  if (!package_id || !state_name || price === undefined)
    return res.status(400).json({ success: false, message: 'package_id, state_name and price are required' });
  try {
    await pool.query(
      'INSERT INTO package_prices (package_id,state_name,price) VALUES (?,?,?) ON DUPLICATE KEY UPDATE price=?',
      [package_id, state_name, price, price]
    );
    res.json({ success: true, message: 'Price saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/:id', async (req, res) => {
  const { price } = req.body;
  await pool.query('UPDATE package_prices SET price=? WHERE id=?', [price, req.params.id]);
  res.json({ success: true, message: 'Updated' });
});

router.delete('/:id', async (req, res) => {
  await pool.query('DELETE FROM package_prices WHERE id=?', [req.params.id]);
  res.json({ success: true, message: 'Deleted' });
});

module.exports = router;
