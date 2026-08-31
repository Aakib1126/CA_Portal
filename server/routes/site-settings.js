const express    = require('express');
const router     = express.Router();
const path       = require('path');
const fs         = require('fs');
const multer     = require('multer');
const { pool }   = require('../db/connection');
const nodemailer = require('nodemailer');

const logoUploadDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'logos');
if (!fs.existsSync(logoUploadDir)) fs.mkdirSync(logoUploadDir, { recursive: true });

const logoStorage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, logoUploadDir),
  filename:    (_req, file, cb) => {
    const ext = path.extname(file.originalname).toLowerCase();
    cb(null, `logo_${Date.now()}${ext}`);
  }
});
const logoFilter = (_req, file, cb) => {
  /image\/(png|jpe?g|gif|webp|svg\+xml)/.test(file.mimetype)
    ? cb(null, true)
    : cb(new Error('Only image files allowed'), false);
};
const uploadLogo = multer({ storage: logoStorage, fileFilter: logoFilter, limits: { fileSize: 2 * 1024 * 1024 } });

// GET / — returns { key: value } object for all settings
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT setting_key, setting_value FROM site_settings');
    const data = {};
    rows.forEach(r => { data[r.setting_key] = r.setting_value; });
    res.json({ success: true, data });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST / — upsert single {key, value} or bulk {settings: [{key,value},...]}
router.post('/', async (req, res) => {
  try {
    const { key, value, settings } = req.body;
    if (settings && Array.isArray(settings)) {
      for (const { key: k, value: v } of settings) {
        await pool.query(
          'INSERT INTO site_settings (setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=?',
          [k, v, v]
        );
      }
    } else if (key !== undefined) {
      await pool.query(
        'INSERT INTO site_settings (setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=?',
        [key, value, value]
      );
    } else {
      return res.status(400).json({ success: false, message: 'Provide key+value or settings array' });
    }
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /:key — update single setting value
router.put('/:key', async (req, res) => {
  try {
    const { value } = req.body;
    await pool.query(
      'INSERT INTO site_settings (setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=?',
      [req.params.key, value, value]
    );
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /upload-logo?type=header|footer — upload and save site logo
router.post('/upload-logo', uploadLogo.single('logo'), async (req, res) => {
  try {
    if (!req.file) return res.status(400).json({ success: false, message: 'No file uploaded' });
    const { type } = req.query;
    if (!['header', 'footer'].includes(type))
      return res.status(400).json({ success: false, message: 'type must be header or footer' });
    const logoUrl = '/uploads/logos/' + req.file.filename;
    const key     = type === 'header' ? 'header_logo' : 'footer_logo';
    await pool.query(
      'INSERT INTO site_settings (setting_key,setting_value) VALUES (?,?) ON DUPLICATE KEY UPDATE setting_value=?',
      [key, logoUrl, logoUrl]
    );
    res.json({ success: true, url: logoUrl });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /test-mail — send a test email using stored SMTP settings
router.post('/test-mail', async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN ('smtp_host','smtp_port','smtp_user','smtp_pass','smtp_secure','email')"
    );
    const cfg = {};
    rows.forEach(r => { cfg[r.setting_key] = r.setting_value; });

    if (!cfg.smtp_user || !cfg.smtp_pass)
      return res.status(400).json({ success: false, message: 'SMTP not configured. Save SMTP settings first.' });

    const transport = nodemailer.createTransport({
      host:   cfg.smtp_host || 'smtp.gmail.com',
      port:   parseInt(cfg.smtp_port) || 587,
      secure: cfg.smtp_secure === '1',
      auth:   { user: cfg.smtp_user, pass: cfg.smtp_pass },
    });
    await transport.sendMail({
      from:    `"CA Office Automation Admin" <${cfg.smtp_user}>`,
      to:      cfg.email || cfg.smtp_user,
      subject: 'CA Office Automation SMTP Test',
      html:    '<p>This is a test email from your CA Office Automation admin panel. SMTP is working correctly!</p>',
    });
    res.json({ success: true });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

module.exports = router;
