
const express  = require('express');
const bcrypt   = require('bcryptjs');
const router   = express.Router();
const { pool } = require('../db/connection');

function requireAdmin(req, res, next) {
  if (req.session && req.session.adminId) return next();
  res.redirect('/admin/login');
}

// ── Login page ────────────────────────────────────────────
router.get('/login', (req, res) => {
  if (req.session && req.session.adminId) return res.redirect('/admin');
  res.render('admin-login', { error: null });
});

router.post('/login', async (req, res) => {
  const { username, password } = req.body;
  if (!username || !password)
    return res.render('admin-login', { error: 'Username and password are required.' });

  try {
    const [[admin]] = await pool.query(
      'SELECT * FROM admin_table WHERE (username=? OR email=?) AND status="active"',
      [username, username]
    );
    if (!admin || !(await bcrypt.compare(password, admin.password)))
      return res.render('admin-login', { error: 'Invalid credentials.' });

    req.session.adminId       = admin.id;
    req.session.adminUsername = admin.username;
    req.session.adminEmail    = admin.email;
    res.redirect('/admin');
  } catch (err) {
    res.render('admin-login', { error: 'Server error. Try again.' });
  }
});

// ── Logout ────────────────────────────────────────────────
router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/admin/login'));
});

// ── Profile page ──────────────────────────────────────────
router.get('/profile', requireAdmin, async (req, res) => {
  const [[admin]] = await pool.query(
    'SELECT id,username,email,mobile_no,created_date,status FROM admin_table WHERE id=?',
    [req.session.adminId]
  );
  res.render('admin-profile', { admin, success: null, error: null });
});

router.post('/profile', requireAdmin, async (req, res) => {
  const { username, email, mobile_no } = req.body;
  try {
    await pool.query(
      'UPDATE admin_table SET username=?, email=?, mobile_no=? WHERE id=?',
      [username, email, mobile_no || null, req.session.adminId]
    );
    req.session.adminUsername = username;
    req.session.adminEmail    = email;
    const [[admin]] = await pool.query(
      'SELECT id,username,email,mobile_no,created_date,status FROM admin_table WHERE id=?',
      [req.session.adminId]
    );
    res.render('admin-profile', { admin, success: 'Profile updated successfully.', error: null });
  } catch (err) {
    const [[admin]] = await pool.query(
      'SELECT id,username,email,mobile_no,created_date,status FROM admin_table WHERE id=?',
      [req.session.adminId]
    );
    res.render('admin-profile', { admin, success: null, error: err.code === 'ER_DUP_ENTRY' ? 'Username or email already taken.' : 'Update failed.' });
  }
});

router.post('/change-password', requireAdmin, async (req, res) => {
  const { current_password, new_password, confirm_password } = req.body;
  const [[admin]] = await pool.query(
    'SELECT id,username,email,mobile_no,created_date,status,password FROM admin_table WHERE id=?',
    [req.session.adminId]
  );
  const safeAdmin = { ...admin };
  delete safeAdmin.password;

  if (new_password !== confirm_password)
    return res.render('admin-profile', { admin: safeAdmin, success: null, error: 'New passwords do not match.' });
  if (new_password.length < 6)
    return res.render('admin-profile', { admin: safeAdmin, success: null, error: 'Password must be at least 6 characters.' });

  const ok = await bcrypt.compare(current_password, admin.password);
  if (!ok)
    return res.render('admin-profile', { admin: safeAdmin, success: null, error: 'Current password is incorrect.' });

  const hash = await bcrypt.hash(new_password, 10);
  await pool.query('UPDATE admin_table SET password=? WHERE id=?', [hash, req.session.adminId]);
  res.render('admin-profile', { admin: safeAdmin, success: 'Password changed successfully.', error: null });
});

// ── Auth check API (used by admin panel JS) ───────────────
router.get('/check', (req, res) => {
  if (req.session && req.session.adminId)
    return res.json({ ok: true, username: req.session.adminUsername });
  res.status(401).json({ ok: false });
});

// ── Password tool API (public, no auth) ───────────────────
router.post('/hash-password', async (req, res) => {
  const { password } = req.body;
  if (!password) return res.status(400).json({ error: 'Password required' });
  const hash = await bcrypt.hash(password, 10);
  res.json({ hash });
});

router.post('/verify-password', async (req, res) => {
  const { password, hash } = req.body;
  if (!password || !hash) return res.status(400).json({ error: 'Both fields required' });
  try {
    const ok = await bcrypt.compare(password, hash);
    res.json({ match: ok });
  } catch {
    res.status(400).json({ error: 'Invalid hash format' });
  }
});

module.exports = { router, requireAdmin };
