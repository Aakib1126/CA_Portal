const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

function getSid(req) {
  return req.session && req.session.clientId ? `client_${req.session.clientId}` : null;
}

// GET /api/cart
router.get('/', async (req, res) => {
  const sid = getSid(req);
  if (!sid) return res.json({ success: true, data: [] });
  try {
    const [rows] = await pool.query(
      `SELECT c.*,
              COALESCE(c.display_name, s.name) AS service_name,
              s.slug, s.icon, s.image, s.short_desc
       FROM cart c LEFT JOIN services s ON c.service_id = s.id
       WHERE c.session_id = ? ORDER BY c.added_at DESC`,
      [sid]
    );
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/cart/count
router.get('/count', async (req, res) => {
  const sid = getSid(req);
  if (!sid) return res.json({ success: true, count: 0 });
  try {
    const [[row]] = await pool.query(
      'SELECT COALESCE(SUM(quantity),0) AS count FROM cart WHERE session_id=?', [sid]
    );
    res.json({ success: true, count: parseInt(row.count) });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/cart/add-package
router.post('/add-package', async (req, res) => {
  const sid = getSid(req);
  if (!sid) return res.status(401).json({ success: false, message: 'Please login to add items to cart', redirect: '/login' });
  const { package_id, state_name, price, currency } = req.body;
  if (!package_id || !state_name || price === undefined)
    return res.status(400).json({ success: false, message: 'package_id, state_name and price required' });
  try {
    const [[pkg]] = await pool.query('SELECT id, name FROM packages WHERE id=? AND is_active=1', [package_id]);
    if (!pkg) return res.status(404).json({ success: false, message: 'Package not found' });

    const [svcRows] = await pool.query(
      `SELECT s.name FROM package_services ps
       JOIN services s ON ps.service_id = s.id
       WHERE ps.package_id = ? ORDER BY ps.sort_order`, [package_id]
    );
    const remarks = svcRows.map(s => s.name).join(', ');

    // Check for existing package cart entry (NULL service_id bypasses unique key)
    const [[existing]] = await pool.query(
      'SELECT id FROM cart WHERE session_id=? AND package_id=? AND state_name=?',
      [sid, package_id, state_name]
    );
    if (existing) {
      await pool.query('UPDATE cart SET quantity=quantity+1 WHERE id=?', [existing.id]);
    } else {
      await pool.query(
        `INSERT INTO cart (session_id, service_id, package_id, item_type, display_name, remarks, state_name, price, currency, quantity)
         VALUES (?, NULL, ?, 'package', ?, ?, ?, ?, ?, 1)`,
        [sid, package_id, pkg.name, remarks, state_name, price, currency||'INR']
      );
    }

    const [[row]] = await pool.query(
      'SELECT COALESCE(SUM(quantity),0) AS count FROM cart WHERE session_id=?', [sid]
    );
    res.json({ success: true, message: 'Package added to cart', count: parseInt(row.count) });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/cart/add
router.post('/add', async (req, res) => {
  const sid = getSid(req);
  if (!sid) return res.status(401).json({ success: false, message: 'Please login to add items to cart', redirect: '/login' });
  const { service_id, state_name, price, currency } = req.body;
  if (!service_id || !state_name || price === undefined)
    return res.status(400).json({ success: false, message: 'service_id, state_name and price required' });
  try {
    await pool.query(
      `INSERT INTO cart (session_id,service_id,state_name,price,currency,quantity) VALUES (?,?,?,?,?,1)
       ON DUPLICATE KEY UPDATE quantity=quantity+1, price=?, currency=?`,
      [sid, service_id, state_name, price, currency||'INR', price, currency||'INR']
    );
    const [[row]] = await pool.query(
      'SELECT COALESCE(SUM(quantity),0) AS count FROM cart WHERE session_id=?', [sid]
    );
    res.json({ success: true, message: 'Added to cart', count: parseInt(row.count) });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PUT /api/cart/:id
router.put('/:id', async (req, res) => {
  const sid = getSid(req);
  if (!sid) return res.status(401).json({ success: false, message: 'Not logged in' });
  const qty = parseInt(req.body.quantity);
  if (!qty || qty < 1) return res.status(400).json({ success: false, message: 'quantity must be >= 1' });
  try {
    await pool.query('UPDATE cart SET quantity=? WHERE id=? AND session_id=?', [qty, req.params.id, sid]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE /api/cart/:id
router.delete('/:id', async (req, res) => {
  const sid = getSid(req);
  if (!sid) return res.status(401).json({ success: false, message: 'Not logged in' });
  try {
    await pool.query('DELETE FROM cart WHERE id=? AND session_id=?', [req.params.id, sid]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE /api/cart (clear all)
router.delete('/', async (req, res) => {
  const sid = getSid(req);
  if (!sid) return res.status(401).json({ success: false, message: 'Not logged in' });
  try {
    await pool.query('DELETE FROM cart WHERE session_id=?', [sid]);
    res.json({ success: true });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
