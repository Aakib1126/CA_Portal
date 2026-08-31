const express = require('express');
const router  = express.Router();
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');
const { pool } = require('../db/connection');

// ── Multer setup ─────────────────────────────────────────
const uploadDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'blog');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename: (_req, file, cb) => {
    const ext  = path.extname(file.originalname).toLowerCase();
    const name = Date.now() + '-' + Math.round(Math.random() * 1e6) + ext;
    cb(null, name);
  },
});

const upload = multer({
  storage,
  limits: { fileSize: 5 * 1024 * 1024 }, // 5 MB
  fileFilter: (_req, file, cb) => {
    if (/^image\/(jpeg|png|webp|gif)$/.test(file.mimetype)) cb(null, true);
    else cb(new Error('Only jpg, png, webp, gif images are allowed'));
  },
});

// ── Helpers ───────────────────────────────────────────────
function autoSlug(title) {
  return title.toLowerCase()
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    + '-' + Date.now();
}

function deleteOldImage(imagePath) {
  if (!imagePath) return;
  const abs = path.join(__dirname, '..', '..', 'public', imagePath);
  fs.unlink(abs, () => {});
}

// GET /api/blog  — all published posts (public)
router.get('/', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM blog_posts WHERE is_published=1 ORDER BY published_at DESC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/blog/all  — all posts including drafts (admin)
router.get('/all', async (_req, res) => {
  try {
    const [rows] = await pool.query(
      'SELECT * FROM blog_posts ORDER BY published_at DESC'
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// GET /api/blog/:id
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM blog_posts WHERE id=?', [req.params.id]);
    if (!rows.length) return res.status(404).json({ success: false, message: 'Post not found' });
    res.json({ success: true, data: rows[0] });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// POST /api/blog  (multipart/form-data)
router.post('/', upload.single('image'), async (req, res) => {
  const { title, excerpt, content, category_tag, author, is_published } = req.body;
  if (!title) {
    if (req.file) deleteOldImage('/uploads/blog/' + req.file.filename);
    return res.status(400).json({ success: false, message: 'title is required' });
  }

  const slug  = autoSlug(title);
  const image = req.file ? '/uploads/blog/' + req.file.filename : null;

  try {
    const [result] = await pool.query(
      `INSERT INTO blog_posts (title, slug, excerpt, content, category_tag, author, is_published, image)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [title, slug, excerpt || '', content || '',
       category_tag || 'General', author || 'CA Office Automation Team',
       is_published !== undefined ? is_published : 1, image]
    );
    const [rows] = await pool.query('SELECT * FROM blog_posts WHERE id=?', [result.insertId]);
    res.status(201).json({ success: true, data: rows[0], message: 'Post created' });
  } catch (err) {
    if (req.file) deleteOldImage('/uploads/blog/' + req.file.filename);
    res.status(500).json({ success: false, message: err.message });
  }
});

// PUT /api/blog/:id  (multipart/form-data)
router.put('/:id', upload.single('image'), async (req, res) => {
  const { title, excerpt, content, category_tag, author, is_published } = req.body;
  try {
    const [exist] = await pool.query('SELECT * FROM blog_posts WHERE id=?', [req.params.id]);
    if (!exist.length) {
      if (req.file) deleteOldImage('/uploads/blog/' + req.file.filename);
      return res.status(404).json({ success: false, message: 'Post not found' });
    }

    let image = exist[0].image; // keep existing by default
    if (req.file) {
      deleteOldImage(exist[0].image); // remove old file
      image = '/uploads/blog/' + req.file.filename;
    }
    // allow explicitly clearing the image
    if (req.body.remove_image === '1') {
      deleteOldImage(exist[0].image);
      image = null;
    }

    await pool.query(
      `UPDATE blog_posts SET
         title        = COALESCE(?, title),
         excerpt      = COALESCE(?, excerpt),
         content      = COALESCE(?, content),
         category_tag = COALESCE(?, category_tag),
         author       = COALESCE(?, author),
         is_published = COALESCE(?, is_published),
         image        = ?
       WHERE id = ?`,
      [title, excerpt, content, category_tag, author, is_published, image, req.params.id]
    );
    const [rows] = await pool.query('SELECT * FROM blog_posts WHERE id=?', [req.params.id]);
    res.json({ success: true, data: rows[0], message: 'Post updated' });
  } catch (err) {
    if (req.file) deleteOldImage('/uploads/blog/' + req.file.filename);
    res.status(500).json({ success: false, message: err.message });
  }
});

// DELETE /api/blog/:id
router.delete('/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT * FROM blog_posts WHERE id=?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Post not found' });
    deleteOldImage(exist[0].image);
    await pool.query('DELETE FROM blog_posts WHERE id=?', [req.params.id]);
    res.json({ success: true, message: 'Post deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Multer error handler ─────────────────────────────────
router.use((err, _req, res, _next) => {
  res.status(400).json({ success: false, message: err.message });
});

module.exports = router;
