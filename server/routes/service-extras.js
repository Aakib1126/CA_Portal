const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// ── TIMELINE ─────────────────────────────────────────────────
router.get('/timeline/:service_id', async (req, res) => {
  try {
    const [data] = await pool.query(
      'SELECT * FROM service_timeline WHERE service_id=? ORDER BY step_number',
      [req.params.service_id]
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/timeline', async (req, res) => {
  try {
    const { service_id, step_number, title, description, duration } = req.body;
    if (!service_id || !title) {
      return res.status(400).json({ success: false, message: 'service_id and title are required' });
    }
    const [result] = await pool.query(
      'INSERT INTO service_timeline (service_id,step_number,title,description,duration) VALUES (?,?,?,?,?)',
      [service_id, step_number || 1, title, description || '', duration || '']
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/timeline/:id', async (req, res) => {
  try {
    const { step_number, title, description, duration } = req.body;
    await pool.query(
      'UPDATE service_timeline SET step_number=?,title=?,description=?,duration=? WHERE id=?',
      [step_number || 1, title, description || '', duration || '', req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/timeline/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM service_timeline WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── FAQS ─────────────────────────────────────────────────────
router.get('/faqs/:service_id', async (req, res) => {
  try {
    const [data] = await pool.query(
      'SELECT * FROM service_faqs WHERE service_id=? ORDER BY sort_order',
      [req.params.service_id]
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/faqs', async (req, res) => {
  try {
    const { service_id, question, answer, sort_order } = req.body;
    if (!service_id || !question) {
      return res.status(400).json({ success: false, message: 'service_id and question are required' });
    }
    const [result] = await pool.query(
      'INSERT INTO service_faqs (service_id,question,answer,sort_order) VALUES (?,?,?,?)',
      [service_id, question, answer || '', sort_order || 0]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/faqs/:id', async (req, res) => {
  try {
    const { question, answer, sort_order } = req.body;
    await pool.query(
      'UPDATE service_faqs SET question=?,answer=?,sort_order=? WHERE id=?',
      [question, answer || '', sort_order || 0, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/faqs/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM service_faqs WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── VARIANTS ─────────────────────────────────────────────────
router.get('/variants/:service_id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM service_variants WHERE service_id=? ORDER BY sort_order',
      [req.params.service_id]
    );
    rows.forEach(v => {
      try { v.features = JSON.parse(v.features || '[]'); } catch { v.features = []; }
    });
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/variants', async (req, res) => {
  try {
    const { service_id, name, price, features, is_popular, sort_order } = req.body;
    if (!service_id || !name) {
      return res.status(400).json({ success: false, message: 'service_id and name are required' });
    }
    const featuresJson = JSON.stringify(Array.isArray(features) ? features : []);
    const [result] = await pool.query(
      'INSERT INTO service_variants (service_id,name,price,features,is_popular,sort_order) VALUES (?,?,?,?,?,?)',
      [service_id, name, price || 0, featuresJson, is_popular ? 1 : 0, sort_order || 0]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/variants/:id', async (req, res) => {
  try {
    const { name, price, features, is_popular, sort_order } = req.body;
    const featuresJson = JSON.stringify(Array.isArray(features) ? features : []);
    await pool.query(
      'UPDATE service_variants SET name=?,price=?,features=?,is_popular=?,sort_order=? WHERE id=?',
      [name, price || 0, featuresJson, is_popular ? 1 : 0, sort_order || 0, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/variants/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM service_variants WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── VIDEOS ───────────────────────────────────────────────────
router.get('/videos/:service_id', async (req, res) => {
  try {
    const [data] = await pool.query(
      'SELECT * FROM service_videos WHERE service_id=? ORDER BY sort_order',
      [req.params.service_id]
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.post('/videos', async (req, res) => {
  try {
    const { service_id, title, url, sort_order } = req.body;
    if (!service_id || !url) {
      return res.status(400).json({ success: false, message: 'service_id and url are required' });
    }
    const [result] = await pool.query(
      'INSERT INTO service_videos (service_id,title,url,sort_order) VALUES (?,?,?,?)',
      [service_id, title || '', url, sort_order || 0]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.put('/videos/:id', async (req, res) => {
  try {
    const { title, url, sort_order } = req.body;
    await pool.query(
      'UPDATE service_videos SET title=?,url=?,sort_order=? WHERE id=?',
      [title || '', url, sort_order || 0, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

router.delete('/videos/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM service_videos WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
