const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/service-prices?service_id=&state=
router.get('/', async (req, res) => {
  const { service_id, state } = req.query;
  try {
    if (service_id && state) {
      const [rows] = await pool.query(
        'SELECT * FROM service_prices WHERE service_id=? AND state_name=?',
        [service_id, state]
      );
      return res.json({ success: true, data: rows[0] || null });
    }
    if (service_id) {
      const [rows] = await pool.query(
        'SELECT * FROM service_prices WHERE service_id=? ORDER BY state_name',
        [service_id]
      );
      return res.json({ success: true, data: rows });
    }
    const [rows] = await pool.query('SELECT * FROM service_prices ORDER BY service_id, state_name');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/service-prices
router.post('/', async (req, res) => {
  const { service_id, state_name, price } = req.body;
  if (!service_id || !state_name || price === undefined)
    return res.status(400).json({ success: false, message: 'service_id, state_name and price are required' });
  try {
    await pool.query(
      'INSERT INTO service_prices (service_id,state_name,price) VALUES (?,?,?) ON DUPLICATE KEY UPDATE price=?',
      [service_id, state_name, price, price]
    );
    const [[row]] = await pool.query(
      'SELECT * FROM service_prices WHERE service_id=? AND state_name=?', [service_id, state_name]
    );
    res.status(201).json({ success: true, data: row, message: 'Price saved' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PUT /api/service-prices/:id
router.put('/:id', async (req, res) => {
  const { state_name, price } = req.body;
  try {
    await pool.query(
      'UPDATE service_prices SET state_name=COALESCE(?,state_name), price=COALESCE(?,price) WHERE id=?',
      [state_name || null, price !== undefined ? price : null, req.params.id]
    );
    const [[row]] = await pool.query('SELECT * FROM service_prices WHERE id=?', [req.params.id]);
    res.json({ success: true, data: row, message: 'Price updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE /api/service-prices/:id
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM service_prices WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Price deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
