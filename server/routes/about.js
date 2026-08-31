const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');

const uploadDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'team');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename:    (_req, file, cb) => cb(null, `team-${Date.now()}${path.extname(file.originalname).toLowerCase()}`)
});
const upload = multer({ storage, limits: { fileSize: 5 * 1024 * 1024 },
  fileFilter: (_req, file, cb) => /image\/(jpeg|png|webp|gif)/.test(file.mimetype) ? cb(null,true) : cb(new Error('Images only')) });

// ── About Settings ──────────────────────────────────────────
router.get('/settings', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT `key`,`value` FROM about_settings');
    const data = {};
    rows.forEach(r => { data[r.key] = r.value; });
    res.json({ success: true, data });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/settings', async (req, res) => {
  try {
    const entries = Object.entries(req.body);
    for (const [key, value] of entries) {
      await pool.query('INSERT INTO about_settings (`key`,`value`) VALUES (?,?) ON DUPLICATE KEY UPDATE `value`=?', [key, value, value]);
    }
    res.json({ success: true, message: 'Settings saved' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

// ── Team Members ────────────────────────────────────────────
router.get('/team', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM team_members ORDER BY sort_order, id');
    res.json({ success: true, data: rows });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.post('/team', upload.single('image'), async (req, res) => {
  const { name, role, specialization, initials, color, sort_order, is_active } = req.body;
  if (!name) return res.status(400).json({ success: false, message: 'Name is required' });
  const image = req.file ? '/uploads/team/' + req.file.filename : null;
  try {
    const [result] = await pool.query(
      'INSERT INTO team_members (name,role,specialization,initials,color,image,sort_order,is_active) VALUES (?,?,?,?,?,?,?,?)',
      [name, role||'', specialization||'', initials||name.split(' ').map(w=>w[0]).join('').substring(0,2).toUpperCase(),
       color||'#1a3c8f', image, sort_order||0, is_active===undefined?1:is_active]
    );
    const [rows] = await pool.query('SELECT * FROM team_members WHERE id=?', [result.insertId]);
    res.status(201).json({ success: true, data: rows[0], message: 'Member added' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.put('/team/:id', upload.single('image'), async (req, res) => {
  const { name, role, specialization, initials, color, sort_order, is_active } = req.body;
  try {
    const [exist] = await pool.query('SELECT id,image FROM team_members WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Member not found' });
    let image;
    if (req.file) {
      image = '/uploads/team/' + req.file.filename;
      if (exist[0].image) {
        const old = path.join(__dirname,'..','..','public',exist[0].image);
        if (fs.existsSync(old)) fs.unlinkSync(old);
      }
    }
    await pool.query(
      `UPDATE team_members SET name=COALESCE(?,name),role=COALESCE(?,role),specialization=COALESCE(?,specialization),
       initials=COALESCE(?,initials),color=COALESCE(?,color),sort_order=COALESCE(?,sort_order),is_active=COALESCE(?,is_active)
       ${image ? ',image=?' : ''} WHERE id=?`,
      image ? [name,role,specialization,initials,color,sort_order,is_active,image,req.params.id]
            : [name,role,specialization,initials,color,sort_order,is_active,req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM team_members WHERE id=?', [req.params.id]);
    res.json({ success: true, data: rows[0], message: 'Member updated' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

router.delete('/team/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT id,image FROM team_members WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Member not found' });
    if (exist[0].image) {
      const p = path.join(__dirname,'..','..','public',exist[0].image);
      if (fs.existsSync(p)) fs.unlinkSync(p);
    }
    await pool.query('DELETE FROM team_members WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Member deleted' });
  } catch (err) { res.status(500).json({ success: false, message: err.message }); }
});

module.exports = router;
