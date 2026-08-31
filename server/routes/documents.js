const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET / — active document_master
router.get('/', async (req, res) => {
  try {
    const [data] = await pool.query('SELECT * FROM document_master WHERE is_active=1 ORDER BY name');
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /all — all documents
router.get('/all', async (req, res) => {
  try {
    const [data] = await pool.query('SELECT * FROM document_master ORDER BY name');
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /service/:service_id — documents attached to a service
router.get('/service/:service_id', async (req, res) => {
  try {
    const [data] = await pool.query(
      `SELECT dm.*, sd.id AS service_document_id, sd.sort_order AS attach_order
       FROM document_master dm
       JOIN service_documents sd ON dm.id = sd.document_id
       WHERE sd.service_id = ?
       ORDER BY sd.sort_order`,
      [req.params.service_id]
    );
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST / — create document_master entry
router.post('/', async (req, res) => {
  try {
    const { name, description, icon, is_active } = req.body;
    if (!name) return res.status(400).json({ success: false, message: 'name is required' });
    const [result] = await pool.query(
      'INSERT INTO document_master (name,description,icon,is_active) VALUES (?,?,?,?)',
      [name, description || '', icon || 'fas fa-file-alt', is_active !== undefined ? is_active : 1]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /:id — update document_master
router.put('/:id', async (req, res) => {
  try {
    const { name, description, icon, is_active } = req.body;
    await pool.query(
      'UPDATE document_master SET name=?,description=?,icon=?,is_active=? WHERE id=?',
      [name, description || '', icon || 'fas fa-file-alt',
       is_active !== undefined ? is_active : 1, req.params.id]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /:id — delete document_master
router.delete('/:id', async (req, res) => {
  try {
    await pool.query('DELETE FROM document_master WHERE id=?', [req.params.id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /attach — attach document to service
router.post('/attach', async (req, res) => {
  try {
    const { service_id, document_id, sort_order } = req.body;
    if (!service_id || !document_id) {
      return res.status(400).json({ success: false, message: 'service_id and document_id are required' });
    }
    const [result] = await pool.query(
      'INSERT INTO service_documents (service_id,document_id,sort_order) VALUES (?,?,?)',
      [service_id, document_id, sort_order || 0]
    );
    res.status(201).json({ success: true, id: result.insertId });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /detach/:service_document_id
router.delete('/detach/:service_document_id', async (req, res) => {
  try {
    await pool.query('DELETE FROM service_documents WHERE id=?', [req.params.service_document_id]);
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
