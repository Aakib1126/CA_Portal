const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/consults — all consults (admin)
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(`
      SELECT c.*,
             l.name        AS expert_name,
             l.initials    AS expert_initials,
             l.color       AS expert_color,
             s.name        AS service_name,
             cl.name       AS client_name,
             cl.email      AS client_email,
             cl.phone      AS client_phone
      FROM consults c
      LEFT JOIN lawyers l  ON c.expert_id  = l.id
      LEFT JOIN services s ON c.service_id = s.id
      LEFT JOIN clients cl ON cl.email     = c.email
      ORDER BY c.created_at DESC
    `);
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/consults/:id
router.get('/:id', async (req, res) => {
  try {
    const [[row]] = await pool.query(`
      SELECT c.*,
             l.name        AS expert_name,
             l.initials    AS expert_initials,
             l.color       AS expert_color,
             s.name        AS service_name
      FROM consults c
      LEFT JOIN lawyers l  ON c.expert_id  = l.id
      LEFT JOIN services s ON c.service_id = s.id
      WHERE c.id = ?`, [req.params.id]);
    if (!row) return res.status(404).json({ success: false, message: 'Not found' });
    res.json({ success: true, data: row });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/consults/:id — update status
router.put('/:id', async (req, res) => {
  const { status } = req.body;
  const valid = ['pending', 'replied', 'closed'];
  if (!valid.includes(status))
    return res.status(400).json({ success: false, message: 'Invalid status' });
  try {
    await pool.query('UPDATE consults SET status=? WHERE id=?', [status, req.params.id]);
    res.json({ success: true, message: 'Status updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/consults/:id
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM consults WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Consult deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/consults/send-otp
router.post('/send-otp', async (req, res) => {
  const { name, email, phone, expert_id, service_id, message } = req.body;
  if (!name || !email)
    return res.status(400).json({ success: false, message: 'name and email are required' });

  const otp = Math.floor(100000 + Math.random() * 900000).toString();

  // Store all data in session for retrieval after OTP verify
  req.session.consultPending = { name, email, phone, expert_id, service_id, message, otp };

  console.log(`\n🟡 OTP for ${email}: ${otp}\n`);

  res.json({ success: true, message: `OTP sent! Check console (dev mode). Your OTP is: ${otp}` });
});

// POST /api/consults/verify-otp
router.post('/verify-otp', async (req, res) => {
  const { otp } = req.body;
  const pending = req.session.consultPending;

  if (!pending)
    return res.status(400).json({ success: false, message: 'No pending consult. Please start again.' });

  if (pending.otp !== otp)
    return res.status(400).json({ success: false, message: 'Invalid OTP. Please try again.' });

  // OTP verified — mark session and keep data for final POST
  req.session.consultPendingVerified = true;

  res.json({ success: true, message: 'OTP verified successfully' });
});

// POST /api/consults — create consult (called after OTP verified)
router.post('/', async (req, res) => {
  if (!req.session.consultPendingVerified || !req.session.consultPending)
    return res.status(400).json({ success: false, message: 'OTP not verified. Please complete verification first.' });

  const { name, email, phone, expert_id, service_id, message } = req.session.consultPending;

  try {
    const [result] = await pool.query(
      `INSERT INTO consults (name,email,phone,expert_id,service_id,message,otp_verified,status)
       VALUES (?,?,?,?,?,?,1,'pending')`,
      [name, email, phone || null, expert_id || null, service_id || null, message || '']
    );
    req.session.consultPendingVerified = false;
    delete req.session.consultPending;
    res.status(201).json({ success: true, id: result.insertId, message: 'Consult submitted successfully' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;