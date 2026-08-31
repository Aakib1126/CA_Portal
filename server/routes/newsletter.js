const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');
const { sendNewsletterWelcome, sendNewsletterAdminNotify } = require('../utils/mailer');

router.post('/subscribe', async (req, res) => {
  try {
    const email = (req.body.email || '').trim().toLowerCase();
    if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return res.status(400).json({ success: false, message: 'Please enter a valid email address.' });
    }

    const [existing] = await pool.query(
      'SELECT id FROM newsletter_subscribers WHERE email = ?', [email]
    );
    if (existing.length) {
      return res.json({ success: false, message: 'This email is already subscribed.' });
    }

    await pool.query('INSERT INTO newsletter_subscribers (email) VALUES (?)', [email]);

    sendNewsletterWelcome(email).catch(e => console.error('Welcome email error:', e.message));
    sendNewsletterAdminNotify(email).catch(e => console.error('Admin notify error:', e.message));

    res.json({ success: true, message: 'Subscribed successfully! Check your inbox.' });
  } catch (err) {
    res.status(500).json({ success: false, message: 'Something went wrong. Please try again.' });
  }
});

// Admin: list all subscribers
router.get('/all', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT id, email, name, subscribed_at, is_active FROM newsletter_subscribers ORDER BY subscribed_at DESC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// Admin: delete subscriber
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM newsletter_subscribers WHERE id = ?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
