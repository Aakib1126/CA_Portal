const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');

// GET /api/consult-settings
router.get('/', async (_req, res) => {
  try {
    const [settingRows] = await pool.query('SELECT * FROM consult_page_settings');
    const [fields]      = await pool.query('SELECT * FROM consult_form_fields ORDER BY sort_order');
    const settings = {};
    settingRows.forEach(r => { settings[r.setting_key] = r.setting_value; });
    res.json({ success: true, settings, fields });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/consult-settings/settings  — bulk update page text settings
router.put('/settings', async (req, res) => {
  const updates = req.body;
  if (!updates || typeof updates !== 'object')
    return res.status(400).json({ success: false, message: 'Body must be a key-value object' });
  try {
    for (const [key, value] of Object.entries(updates)) {
      await pool.query(
        'INSERT INTO consult_page_settings (setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=?',
        [key, value, value]
      );
    }
    res.json({ success: true, message: 'Settings saved' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/consult-settings/fields/:key  — update a single form field config
router.put('/fields/:key', async (req, res) => {
  const { label, placeholder, is_enabled, is_required } = req.body;
  try {
    const [exist] = await pool.query('SELECT field_key FROM consult_form_fields WHERE field_key=?', [req.params.key]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Field not found' });
    await pool.query(
      `UPDATE consult_form_fields
       SET label=COALESCE(?,label), placeholder=COALESCE(?,placeholder),
           is_enabled=COALESCE(?,is_enabled), is_required=COALESCE(?,is_required)
       WHERE field_key=?`,
      [label ?? null, placeholder ?? null, is_enabled ?? null, is_required ?? null, req.params.key]
    );
    const [[updated]] = await pool.query('SELECT * FROM consult_form_fields WHERE field_key=?', [req.params.key]);
    res.json({ success: true, data: updated, message: 'Field updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
