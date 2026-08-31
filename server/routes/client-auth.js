const express = require('express');
const bcrypt  = require('bcryptjs');
const crypto  = require('crypto');
const router  = express.Router();
const { pool } = require('../db/connection');

// ── Middleware ────────────────────────────────────────────
function requireClient(req, res, next) {
  if (req.session && req.session.clientId) return next();
  req.session.returnTo = req.originalUrl;
  return res.redirect('/login');
}

// ── Helpers ───────────────────────────────────────────────
async function getNav() {
  const [cats]    = await pool.query('SELECT * FROM categories WHERE is_active=1 ORDER BY sort_order LIMIT 4');
  const [subcats] = await pool.query('SELECT * FROM subcategories WHERE is_active=1 ORDER BY category_id, sort_order');
  const [svcs]    = await pool.query('SELECT id,name,slug,category_id,subcategory_id FROM services WHERE is_active=1 ORDER BY name LIMIT 200');
  subcats.forEach(sub => { sub.services = svcs.filter(s => s.subcategory_id === sub.id); });
  cats.forEach(cat => {
    cat.subcats  = subcats.filter(s => s.category_id === cat.id);
    cat.services = svcs.filter(s => s.category_id === cat.id && !s.subcategory_id);
  });
  return cats;
}

function getCartSid(req) {
  return req.session && req.session.clientId ? `client_${req.session.clientId}` : null;
}

// ═══════════════════════════════════════════════════════════
// PAGE ROUTES
// ═══════════════════════════════════════════════════════════

// ── Login ─────────────────────────────────────────────────
router.get('/login', async (req, res) => {
  if (req.session && req.session.clientId) return res.redirect('/');
  const nav = await getNav().catch(() => []);
  res.render('client-login', {
    title: 'Login – CA Office Automation',
    nav,
    error: req.query.error || null,
    success: req.query.registered ? 'Account created! Please log in.' : null,
    next: req.query.next || req.session.returnTo || ''
  });
});

router.post('/login', async (req, res) => {
  const { email, password, next } = req.body;
  const returnNext = next || '';
  const nav = await getNav().catch(() => []);
  if (!email || !password) {
    return res.render('client-login', { title: 'Login – CA Office Automation', nav, error: 'Email and password are required.', success: null, next: returnNext });
  }
  try {
    const [[client]] = await pool.query(
      'SELECT * FROM clients WHERE email=? AND is_active=1', [email.trim().toLowerCase()]
    );
    if (!client || !(await bcrypt.compare(password, client.password))) {
      return res.render('client-login', { title: 'Login – CA Office Automation', nav, error: 'Invalid email or password.', success: null, next: returnNext });
    }
    req.session.clientId    = client.id;
    req.session.clientName  = client.name;
    req.session.clientEmail = client.email;
    const returnTo = returnNext || req.session.returnTo || '/';
    delete req.session.returnTo;
    return res.redirect(returnTo);
  } catch (err) {
    console.error(err);
    res.render('client-login', { title: 'Login – CA Office Automation', nav, error: 'Server error. Please try again.', success: null, next: returnNext });
  }
});

// ── Signup ────────────────────────────────────────────────
router.get('/signup', async (req, res) => {
  if (req.session && req.session.clientId) return res.redirect('/');
  const nav = await getNav().catch(() => []);
  res.render('client-signup', {
    title: 'Create Account – CA Office Automation',
    nav,
    error: null,
    next: req.query.next || req.session.returnTo || ''
  });
});

router.post('/signup', async (req, res) => {
  const { name, email, phone, password, confirm_password, next } = req.body;
  const returnNext = next || '';
  const nav = await getNav().catch(() => []);
  if (!name || !email || !password)
    return res.render('client-signup', { title: 'Create Account – CA Office Automation', nav, error: 'Name, email and password are required.', next: returnNext });
  if (password !== confirm_password)
    return res.render('client-signup', { title: 'Create Account – CA Office Automation', nav, error: 'Passwords do not match.', next: returnNext });
  if (password.length < 6)
    return res.render('client-signup', { title: 'Create Account – CA Office Automation', nav, error: 'Password must be at least 6 characters.', next: returnNext });
  try {
    const [[existing]] = await pool.query('SELECT id FROM clients WHERE email=?', [email.trim().toLowerCase()]);
    if (existing)
      return res.render('client-signup', { title: 'Create Account – CA Office Automation', nav, error: 'An account with this email already exists.', next: returnNext });
    const hash = await bcrypt.hash(password, 10);
    const [result] = await pool.query(
      'INSERT INTO clients (name,email,phone,password) VALUES (?,?,?,?)',
      [name.trim(), email.trim().toLowerCase(), phone || null, hash]
    );
    req.session.clientId    = result.insertId;
    req.session.clientName  = name.trim();
    req.session.clientEmail = email.trim().toLowerCase();
    const returnTo = returnNext || req.session.returnTo || '/';
    delete req.session.returnTo;
    return res.redirect(returnTo);
  } catch (err) {
    console.error(err);
    res.render('client-signup', { title: 'Create Account – CA Office Automation', nav, error: 'Registration failed. Please try again.', next: returnNext });
  }
});

// ── Logout ────────────────────────────────────────────────
router.get('/logout', (req, res) => {
  req.session.destroy(() => res.redirect('/'));
});

// ── Forgot Password ───────────────────────────────────────
router.get('/forgot-password', async (req, res) => {
  const nav = await getNav().catch(() => []);
  res.render('client-forgot-password', { title: 'Forgot Password – CA Office Automation', nav, error: null, success: null });
});

router.post('/forgot-password', async (req, res) => {
  const { email } = req.body;
  const nav = await getNav().catch(() => []);
  try {
    const [[client]] = await pool.query(
      'SELECT * FROM clients WHERE email=? AND is_active=1', [email.trim().toLowerCase()]
    );
    if (!client) {
      return res.render('client-forgot-password', {
        title: 'Forgot Password – CA Office Automation', nav, error: null,
        success: 'If that email is registered, a password reset link has been sent.'
      });
    }
    const token   = crypto.randomBytes(32).toString('hex');
    const expires = new Date(Date.now() + 60 * 60 * 1000);
    await pool.query('UPDATE clients SET reset_token=?, reset_expires=? WHERE id=?', [token, expires, client.id]);
    const resetLink = `${req.protocol}://${req.get('host')}/reset-password/${token}`;
    return res.render('client-forgot-password', {
      title: 'Forgot Password – CA Office Automation', nav, error: null,
      success: `Reset link (dev): <a href="${resetLink}" style="color:var(--blue);word-break:break-all">${resetLink}</a>`
    });
  } catch (err) {
    console.error(err);
    res.render('client-forgot-password', { title: 'Forgot Password – CA Office Automation', nav, error: 'Server error. Try again.', success: null });
  }
});

// ── Reset Password ────────────────────────────────────────
router.get('/reset-password/:token', async (req, res) => {
  const nav = await getNav().catch(() => []);
  try {
    const [[client]] = await pool.query(
      'SELECT id FROM clients WHERE reset_token=? AND reset_expires > NOW()', [req.params.token]
    );
    if (!client)
      return res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: 'This reset link has expired or is invalid.', token: '', success: null });
    res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: null, token: req.params.token, success: null });
  } catch (err) {
    res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: 'Server error.', token: '', success: null });
  }
});

router.post('/reset-password/:token', async (req, res) => {
  const { password, confirm_password } = req.body;
  const nav = await getNav().catch(() => []);
  if (password !== confirm_password)
    return res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: 'Passwords do not match.', token: req.params.token, success: null });
  if (password.length < 6)
    return res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: 'Password must be at least 6 characters.', token: req.params.token, success: null });
  try {
    const [[client]] = await pool.query(
      'SELECT id FROM clients WHERE reset_token=? AND reset_expires > NOW()', [req.params.token]
    );
    if (!client)
      return res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: 'This reset link has expired or is invalid.', token: '', success: null });
    const hash = await bcrypt.hash(password, 10);
    await pool.query('UPDATE clients SET password=?, reset_token=NULL, reset_expires=NULL WHERE id=?', [hash, client.id]);
    res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: null, token: '', success: 'Password changed! You can now login.' });
  } catch (err) {
    res.render('client-reset-password', { title: 'Reset Password – CA Office Automation', nav, error: 'Server error.', token: req.params.token, success: null });
  }
});

// ── My Services ───────────────────────────────────────────
router.get('/my-services', requireClient, async (req, res) => {
  try {
    const nav = await getNav();
    const clientId = req.session.clientId;

    const [orders] = await pool.query(`
      SELECT o.id, o.status, o.order_type, o.created_at, o.transaction_id,
             GROUP_CONCAT(oi.service_name                           ORDER BY oi.id SEPARATOR '||') AS services,
             GROUP_CONCAT(COALESCE(oi.service_id,'')               ORDER BY oi.id SEPARATOR '||') AS service_ids,
             GROUP_CONCAT(COALESCE(oi.package_id,'')               ORDER BY oi.id SEPARATOR '||') AS package_ids,
             GROUP_CONCAT(COALESCE(oi.item_type,'service')         ORDER BY oi.id SEPARATOR '||') AS item_types,
             GROUP_CONCAT(COALESCE(oi.remarks,'')                  ORDER BY oi.id SEPARATOR '||') AS item_remarks,
             SUM(oi.price * oi.quantity) AS total
      FROM orders o
      LEFT JOIN order_items oi ON o.id = oi.order_id
      WHERE o.client_id = ?
      GROUP BY o.id
      ORDER BY o.created_at DESC`, [clientId]);

    const [ratedRows] = await pool.query(
      'SELECT service_id, rating FROM ratings WHERE client_id=?', [clientId]);
    const ratedMap = {};
    ratedRows.forEach(r => { ratedMap[r.service_id] = r.rating; });

    const [pkgRatedRows] = await pool.query(
      'SELECT package_id, rating FROM package_ratings WHERE client_id=?', [clientId]);
    const pkgRatedMap = {};
    pkgRatedRows.forEach(r => { pkgRatedMap[r.package_id] = r.rating; });

    const orderIds = orders.map(o => o.id);
    const invoiceMap = {};
    if (orderIds.length) {
      const [invRows] = await pool.query(
        `SELECT order_id, id AS inv_id, payment_status FROM invoices WHERE order_id IN (${orderIds.map(()=>'?').join(',')})`,
        orderIds
      );
      invRows.forEach(r => { invoiceMap[r.order_id] = r; });
    }

    orders.forEach(o => {
      o.serviceList  = o.services     ? o.services.split('||')      : [];
      o.serviceIds   = o.service_ids  ? o.service_ids.split('||').map(x => x ? parseInt(x) : null)  : [];
      o.packageIds   = o.package_ids  ? o.package_ids.split('||').map(x => x ? parseInt(x) : null)  : [];
      o.itemTypes    = o.item_types   ? o.item_types.split('||')    : [];
      o.itemRemarks  = o.item_remarks ? o.item_remarks.split('||')  : [];
    });

    res.render('my-services', { title: 'My Services – CA Office Automation', nav, orders, ratedMap, pkgRatedMap, invoiceMap, page: '' });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── Rate a service ────────────────────────────────────────
router.post('/rate-service/:id', requireClient, async (req, res) => {
  const r = parseInt(req.body.rating);
  if (!r || r < 1 || r > 5)
    return res.status(400).json({ success: false, message: 'Rating must be 1–5' });
  const serviceId = parseInt(req.params.id);
  const clientId  = req.session.clientId;
  try {
    // Verify the client actually ordered this service
    const [[item]] = await pool.query(
      `SELECT oi.id FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       WHERE o.client_id=? AND oi.service_id=? LIMIT 1`,
      [clientId, serviceId]
    );
    if (!item) return res.status(403).json({ success: false, message: 'You have not ordered this service' });

    await pool.query(
      'INSERT INTO ratings (client_id, service_id, rating) VALUES (?,?,?) ON DUPLICATE KEY UPDATE rating=VALUES(rating)',
      [clientId, serviceId, r]
    );

    // Sync avg_rating back to the services table
    await pool.query(
      `UPDATE services SET rating = (SELECT ROUND(AVG(rating), 1) FROM ratings WHERE service_id = ?) WHERE id = ?`,
      [serviceId, serviceId]
    );

    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Rate a package ────────────────────────────────────────
router.post('/rate-package/:id', requireClient, async (req, res) => {
  const r = parseInt(req.body.rating);
  if (!r || r < 1 || r > 5)
    return res.status(400).json({ success: false, message: 'Rating must be 1–5' });
  const packageId = parseInt(req.params.id);
  const clientId  = req.session.clientId;
  try {
    const [[item]] = await pool.query(
      `SELECT oi.id FROM order_items oi
       JOIN orders o ON oi.order_id = o.id
       WHERE o.client_id=? AND oi.package_id=? LIMIT 1`,
      [clientId, packageId]
    );
    if (!item) return res.status(403).json({ success: false, message: 'You have not ordered this package' });

    await pool.query(
      'INSERT INTO package_ratings (client_id,package_id,rating) VALUES (?,?,?) ON DUPLICATE KEY UPDATE rating=VALUES(rating)',
      [clientId, packageId, r]
    );
    await pool.query(
      `UPDATE packages SET avg_rating=(SELECT ROUND(AVG(rating),1) FROM package_ratings WHERE package_id=?) WHERE id=?`,
      [packageId, packageId]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Edit Profile ──────────────────────────────────────────
router.get('/edit-profile', requireClient, async (req, res) => {
  try {
    const nav = await getNav();
    const [[profile]] = await pool.query(
      'SELECT id,name,email,phone,city,state,address,pincode,gst_number FROM clients WHERE id=?',
      [req.session.clientId]
    );
    res.render('edit-profile', { title: 'Edit Profile – CA Office Automation', nav, profile, success: null, error: null, page: '' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

router.post('/edit-profile', requireClient, async (req, res) => {
  const { name, email, phone, city, state, address, pincode, gst_number } = req.body;
  try {
    const nav = await getNav();
    await pool.query(
      'UPDATE clients SET name=?,email=?,phone=?,city=?,state=?,address=?,pincode=?,gst_number=? WHERE id=?',
      [name.trim(), email.trim().toLowerCase(), phone || null, city || null, state || null, address || null, pincode || null, gst_number || null, req.session.clientId]
    );
    req.session.clientName  = name.trim();
    req.session.clientEmail = email.trim().toLowerCase();
    const [[profile]] = await pool.query(
      'SELECT id,name,email,phone,city,state,address,pincode,gst_number FROM clients WHERE id=?', [req.session.clientId]
    );
    res.render('edit-profile', { title: 'Edit Profile – CA Office Automation', nav, profile, success: 'Profile updated successfully.', error: null, page: '' });
  } catch (err) {
    const nav = await getNav();
    const [[profile]] = await pool.query(
      'SELECT id,name,email,phone,city,state,address,pincode,gst_number FROM clients WHERE id=?', [req.session.clientId]
    );
    res.render('edit-profile', { title: 'Edit Profile – CA Office Automation', nav, profile, success: null, error: err.code === 'ER_DUP_ENTRY' ? 'That email is already taken.' : 'Update failed.', page: '' });
  }
});

// ── Checkout ──────────────────────────────────────────────
router.get('/checkout', requireClient, async (req, res) => {
  try {
    const nav = await getNav();
    const [[profile]] = await pool.query(
      'SELECT id,name,email,phone,city,state,address,pincode,gst_number FROM clients WHERE id=?',
      [req.session.clientId]
    );
    const sid = getCartSid(req);
    const [cartItems] = await pool.query(
      `SELECT c.*, COALESCE(c.display_name, s.name) AS service_name, s.slug, s.icon
       FROM cart c LEFT JOIN services s ON c.service_id = s.id
       WHERE c.session_id = ? ORDER BY c.added_at DESC`,
      [sid]
    );
    if (!cartItems.length) return res.redirect('/cart');
    const subtotal  = cartItems.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0);
    const currency  = cartItems[0]?.currency || 'INR';
    res.render('checkout', { title: 'Checkout – CA Office Automation', nav, profile, cartItems, subtotal, currency, error: null, page: '' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

router.post('/checkout', requireClient, async (req, res) => {
  const { name, email, phone, address, landmark, city, pincode, gst_number } = req.body;
  if (!name || !email || !phone || !address || !city || !pincode) {
    const nav = await getNav();
    const [[profile]] = await pool.query('SELECT id,name,email,phone,city,state,address,pincode,gst_number FROM clients WHERE id=?', [req.session.clientId]);
    const sid = getCartSid(req);
    const [cartItems] = await pool.query(
      `SELECT c.*, s.name AS service_name, s.slug, s.icon FROM cart c JOIN services s ON c.service_id=s.id WHERE c.session_id=? ORDER BY c.added_at DESC`, [sid]
    );
    const subtotal = cartItems.reduce((sum, i) => sum + Number(i.price) * i.quantity, 0);
    const currency = cartItems[0]?.currency || 'INR';
    return res.render('checkout', { title: 'Checkout – CA Office Automation', nav, profile, cartItems, subtotal, currency, error: 'Please fill all required fields.', page: '' });
  }
  try {
    const sid = getCartSid(req);
    const [cartItems] = await pool.query(
      `SELECT c.*, COALESCE(c.display_name, s.name) AS service_name
       FROM cart c LEFT JOIN services s ON c.service_id=s.id
       WHERE c.session_id=? ORDER BY c.added_at DESC`, [sid]
    );
    if (!cartItems.length) return res.redirect('/cart');

    const [result] = await pool.query(
      `INSERT INTO orders (client_id,name,email,phone,address,landmark,city,pincode,gst_number,status,order_type)
       VALUES (?,?,?,?,?,?,?,?,?,'pending','checkout')`,
      [req.session.clientId, name.trim(), email.trim(), phone.trim(), address.trim(), landmark || null, city.trim(), pincode.trim(), gst_number || null]
    );
    const orderId = result.insertId;

    for (const item of cartItems) {
      const itemType = item.item_type || 'service';
      await pool.query(
        `INSERT INTO order_items (order_id,service_id,package_id,item_type,service_name,state_name,price,currency,quantity,remarks)
         VALUES (?,?,?,?,?,?,?,?,?,?)`,
        [orderId, item.service_id || null, item.package_id || null, itemType,
         item.service_name, item.state_name, item.price, item.currency || 'INR', item.quantity, item.remarks || null]
      );
    }

    await pool.query('DELETE FROM cart WHERE session_id=?', [sid]);
    res.redirect(`/payment?order=${orderId}`);
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ═══════════════════════════════════════════════════════════
// JSON API ROUTES
// ═══════════════════════════════════════════════════════════

// GET /api/client/me
router.get('/api/client/me', (req, res) => {
  if (!req.session || !req.session.clientId) return res.status(401).json({ ok: false });
  res.json({ ok: true, id: req.session.clientId, name: req.session.clientName, email: req.session.clientEmail });
});

// GET /api/client/profile
router.get('/api/client/profile', requireClient, async (req, res) => {
  try {
    const [[client]] = await pool.query(
      'SELECT id,name,email,phone,city,state,address,pincode,gst_number,created_at FROM clients WHERE id=?',
      [req.session.clientId]
    );
    res.json({ ok: true, data: client });
  } catch (err) { res.status(500).json({ ok: false, message: err.message }); }
});

// PUT /api/client/profile
router.put('/api/client/profile', requireClient, async (req, res) => {
  const { name, email, phone, city, state, address, pincode, gst_number } = req.body;
  try {
    await pool.query(
      'UPDATE clients SET name=?,email=?,phone=?,city=?,state=?,address=?,pincode=?,gst_number=? WHERE id=?',
      [name, email?.trim().toLowerCase(), phone || null, city || null, state || null, address || null, pincode || null, gst_number || null, req.session.clientId]
    );
    req.session.clientName  = name;
    req.session.clientEmail = email;
    res.json({ ok: true, message: 'Profile updated' });
  } catch (err) {
    res.status(500).json({ ok: false, message: err.code === 'ER_DUP_ENTRY' ? 'Email already taken.' : err.message });
  }
});

module.exports = { router, requireClient };
