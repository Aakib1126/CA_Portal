const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

function makeSlug(name) {
  return name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now();
}

async function syncServices(packageId, raw) {
  if (raw === undefined) return;
  const ids = Array.isArray(raw) ? raw.map(Number) : JSON.parse(raw || '[]').map(Number);
  await pool.query('DELETE FROM package_services WHERE package_id=?', [packageId]);
  if (ids.length) {
    const vals = ids.filter(Boolean).map((id, i) => [packageId, id, i]);
    await pool.query('INSERT INTO package_services (package_id,service_id,sort_order) VALUES ?', [vals]);
  }
}

// GET /api/packages — active (public)
router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS cat_name, c.slug AS cat_slug,
              (SELECT COUNT(*) FROM package_services ps WHERE ps.package_id=p.id) AS service_count
       FROM packages p LEFT JOIN categories c ON p.category_id=c.id
       WHERE p.is_active=1 ORDER BY p.sort_order, p.id`
    );
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/packages/all — admin
router.get('/all', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS cat_name,
              (SELECT COUNT(*) FROM package_services ps WHERE ps.package_id=p.id) AS service_count
       FROM packages p LEFT JOIN categories c ON p.category_id=c.id
       ORDER BY p.sort_order, p.id`
    );
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/packages/category/:cat_id
router.get('/category/:cat_id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT p.*, c.name AS cat_name,
              (SELECT COUNT(*) FROM package_services ps WHERE ps.package_id=p.id) AS service_count
       FROM packages p LEFT JOIN categories c ON p.category_id=c.id
       WHERE p.category_id=? AND p.is_active=1 ORDER BY p.sort_order`,
      [req.params.cat_id]
    );
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// GET /api/packages/:id — single with services
router.get('/:id', async (req, res) => {
  try {
    const [[pkg]] = await pool.query(
      `SELECT p.*, c.name AS cat_name FROM packages p
       LEFT JOIN categories c ON p.category_id=c.id WHERE p.id=?`,
      [req.params.id]
    );
    if (!pkg) return res.status(404).json({ success: false, message: 'Package not found' });
    const [services] = await pool.query(
      `SELECT s.id,s.name,s.slug,s.short_desc,s.price,s.icon,s.image FROM services s
       JOIN package_services ps ON s.id=ps.service_id
       WHERE ps.package_id=? ORDER BY ps.sort_order`,
      [pkg.id]
    );
    pkg.services    = services;
    pkg.service_ids = services.map(s => s.id);
    res.json({ success: true, data: pkg });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// POST /api/packages
router.post('/', async (req, res) => {
  const { name, short_desc, description, price, price_usd, price_eur, category_id, is_featured, sort_order, service_ids } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'name is required' });
  try {
    const slug = makeSlug(name);
    const [result] = await pool.query(
      'INSERT INTO packages (name,slug,short_desc,description,price,price_usd,price_eur,category_id,is_featured,sort_order) VALUES (?,?,?,?,?,?,?,?,?,?)',
      [name, slug, short_desc||'', description||'', price||0, price_usd||null, price_eur||null, category_id||null, is_featured?1:0, sort_order||0]
    );
    await syncServices(result.insertId, service_ids);
    const [[pkg]] = await pool.query('SELECT * FROM packages WHERE id=?', [result.insertId]);
    res.status(201).json({ success: true, data: pkg, message: 'Package created' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// PUT /api/packages/:id
router.put('/:id', async (req, res) => {
  const { name, short_desc, description, price, price_usd, price_eur, category_id, is_active, is_featured, sort_order, service_ids } = req.body;
  try {
    const [exist] = await pool.query('SELECT id FROM packages WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Package not found' });
    await pool.query(
      `UPDATE packages SET
        name=COALESCE(?,name), short_desc=COALESCE(?,short_desc), description=COALESCE(?,description),
        price=COALESCE(?,price), price_usd=?, price_eur=?,
        category_id=COALESCE(?,category_id),
        is_active=COALESCE(?,is_active), is_featured=COALESCE(?,is_featured), sort_order=COALESCE(?,sort_order)
       WHERE id=?`,
      [name, short_desc, description, price, price_usd||null, price_eur||null, category_id||null, is_active, is_featured, sort_order, req.params.id]
    );
    await syncServices(req.params.id, service_ids);
    const [[pkg]] = await pool.query('SELECT * FROM packages WHERE id=?', [req.params.id]);
    res.json({ success: true, data: pkg, message: 'Package updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// DELETE /api/packages/:id
router.delete('/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT id FROM packages WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Package not found' });
    await pool.query('DELETE FROM packages WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Package deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
