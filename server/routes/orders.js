const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/orders
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT
        o.*,
        s.name                                                           AS service_name,
        cl.name                                                          AS client_name,
        cl.phone                                                         AS client_phone_db,
        GROUP_CONCAT(oi.service_name ORDER BY oi.id SEPARATOR ', ')     AS all_services,
        SUM(oi.price * oi.quantity)                                      AS order_total,
        MAX(CASE WHEN oi.item_type='package' THEN 1 ELSE 0 END)         AS has_package,
        inv.id                                                           AS inv_id,
        inv.payment_status                                               AS inv_payment_status
      FROM orders o
      LEFT JOIN services    s   ON o.service_id = s.id
      LEFT JOIN clients     cl  ON o.client_id  = cl.id
      LEFT JOIN order_items oi  ON o.id = oi.order_id
      LEFT JOIN invoices    inv ON o.id = inv.order_id
      GROUP BY o.id
      ORDER BY o.created_at DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/orders/stats
router.get('/stats', async (req, res) => {
  try {
    const [byStatus] = await pool.query(`SELECT status, COUNT(*) AS count FROM orders GROUP BY status`);
    const [byService] = await pool.query(`
      SELECT s.name AS service_name, COUNT(o.id) AS count
      FROM orders o LEFT JOIN services s ON o.service_id = s.id
      GROUP BY o.service_id ORDER BY count DESC LIMIT 6`);
    const [monthly] = await pool.query(`
      SELECT DATE_FORMAT(created_at,'%b %Y') AS month, COUNT(*) AS count
      FROM orders WHERE created_at >= DATE_SUB(NOW(), INTERVAL 6 MONTH)
      GROUP BY month ORDER BY created_at ASC`);
    res.json({ success: true, data: { byStatus, byService, monthly } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/orders/:id
router.get('/:id', async (req, res) => {
  try {
    const [[order]] = await pool.query(`
      SELECT o.*, s.name AS service_name, cl.name AS client_name, cl.phone AS client_phone_db
      FROM orders o
      LEFT JOIN services s  ON o.service_id = s.id
      LEFT JOIN clients  cl ON o.client_id  = cl.id
      WHERE o.id = ?`, [req.params.id]);
    if (!order) return res.status(404).json({ success: false, message: 'Order not found' });
    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id=? ORDER BY id', [req.params.id]);
    res.json({ success: true, data: { ...order, items } });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/orders (public enquiry form)
router.post('/', async (req, res) => {
  const { name, email, phone, service_id, message } = req.body;
  if (!name || !email)
    return res.status(400).json({ success: false, message: 'name and email are required' });
  try {
    const [result] = await pool.query(
      'INSERT INTO orders (name, email, phone, service_id, message) VALUES (?, ?, ?, ?, ?)',
      [name, email, phone || null, service_id || null, message || '']
    );
    res.status(201).json({ success: true, id: result.insertId, message: 'Enquiry submitted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/orders/:id/status
router.patch('/:id/status', async (req, res) => {
  const { status } = req.body;
  const valid = ['pending', 'processing', 'completed', 'cancelled'];
  if (!valid.includes(status))
    return res.status(400).json({ success: false, message: 'Invalid status' });
  try {
    await pool.query('UPDATE orders SET status=? WHERE id=?', [status, req.params.id]);
    res.json({ success: true, message: 'Status updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PATCH /api/orders/:id/transaction
router.patch('/:id/transaction', async (req, res) => {
  const { transaction_id } = req.body;
  if (!transaction_id)
    return res.status(400).json({ success: false, message: 'transaction_id required' });
  try {
    await pool.query('UPDATE orders SET transaction_id=? WHERE id=?', [transaction_id, req.params.id]);
    res.json({ success: true, message: 'Transaction ID saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/orders/:id/payment-status
router.post('/:id/payment-status', async (req, res) => {
  const { status } = req.body;
  if (!['paid', 'unpaid'].includes(status))
    return res.status(400).json({ success: false, message: 'Status must be paid or unpaid' });
  const orderId = parseInt(req.params.id);
  try {
    const [[existing]] = await pool.query('SELECT id, payment_status FROM invoices WHERE order_id=?', [orderId]);
    if (existing) {
      if (existing.payment_status === 'paid')
        return res.status(400).json({ success: false, message: 'Invoice already marked as paid and cannot be changed' });
      await pool.query(
        'UPDATE invoices SET payment_status=?, paid_at=? WHERE order_id=?',
        [status, status === 'paid' ? new Date() : null, orderId]
      );
      const [[inv]] = await pool.query('SELECT id FROM invoices WHERE order_id=?', [orderId]);
      return res.json({ success: true, invoice_id: inv.id, payment_status: status });
    } else {
      const [result] = await pool.query(
        'INSERT INTO invoices (order_id, payment_status, paid_at) VALUES (?,?,?)',
        [orderId, status, status === 'paid' ? new Date() : null]
      );
      return res.json({ success: true, invoice_id: result.insertId, payment_status: status });
    }
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/orders/:id
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM orders WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Order deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
