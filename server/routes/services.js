const express = require('express');
const router  = express.Router();
const { pool } = require('../db/connection');
const multer  = require('multer');
const path    = require('path');
const fs      = require('fs');

// ── Multer setup for service images ──────────────────────────
const uploadDir = path.join(__dirname, '..', '..', 'public', 'uploads', 'services');
if (!fs.existsSync(uploadDir)) fs.mkdirSync(uploadDir, { recursive: true });

const storage = multer.diskStorage({
  destination: (_req, _file, cb) => cb(null, uploadDir),
  filename:    (_req, file, cb) => {
    const ext  = path.extname(file.originalname).toLowerCase();
    const name = `svc-${Date.now()}-${Math.round(Math.random()*1e6)}${ext}`;
    cb(null, name);
  }
});
const fileFilter = (_req, file, cb) => {
  if (/image\/(jpeg|png|webp|gif|svg\+xml)/.test(file.mimetype)) cb(null, true);
  else cb(new Error('Only image files allowed'));
};
const upload = multer({ storage, fileFilter, limits: { fileSize: 5 * 1024 * 1024 } });

// ── GET /api/services  (active only — for public frontend) ───
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, c.name AS cat_name, c.color AS cat_color
       FROM services s LEFT JOIN categories c ON s.category_id = c.id
       WHERE s.is_active = 1 ORDER BY c.sort_order, s.name `
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/services/all  (admin — includes inactive) ───────
router.get('/all', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, c.name AS cat_name,
              ROUND(COALESCE(AVG(r.rating), 0), 1) AS avg_rating,
              COUNT(r.id)                           AS rating_count
       FROM services s
       LEFT JOIN categories c ON s.category_id = c.id
       LEFT JOIN ratings    r ON r.service_id  = s.id
       GROUP BY s.id
       ORDER BY c.sort_order, s.name`
    );
    res.json({ success: true, data: rows });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── GET /api/services/:id ────────────────────────────────────
router.get('/:id', async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT s.*, c.name AS cat_name,
              ROUND(COALESCE(AVG(r.rating), 0), 1) AS avg_rating,
              COUNT(r.id) AS rating_count
       FROM services s
       LEFT JOIN categories c ON s.category_id = c.id
       LEFT JOIN ratings r ON r.service_id = s.id
       WHERE s.id = ?
       GROUP BY s.id`,
      [req.params.id]
    );
    if (!rows.length) return res.status(404).json({ success: false, message: 'Service not found' });

    // Also fetch linked documents and faqs
    const [reqDocs] = await pool.query(
      `SELECT dm.id FROM service_documents sd JOIN document_master dm ON sd.document_id=dm.id
       WHERE sd.service_id=? AND sd.doc_type='required' ORDER BY sd.sort_order`, [req.params.id]);
    const [delDocs] = await pool.query(
      `SELECT dm.id FROM service_documents sd JOIN document_master dm ON sd.document_id=dm.id
       WHERE sd.service_id=? AND sd.doc_type='deliverable' ORDER BY sd.sort_order`, [req.params.id]);
    const [faqLinks] = await pool.query(
      'SELECT faq_id FROM service_faq_links WHERE service_id=? ORDER BY sort_order', [req.params.id]);
    const [processLinks] = await pool.query(
      'SELECT process_id FROM service_process_links WHERE service_id=? ORDER BY sort_order', [req.params.id]);
    const [benefitLinks] = await pool.query(
      'SELECT benefit_id FROM service_benefit_links WHERE service_id=? ORDER BY sort_order', [req.params.id]);
    const [timelineLinks] = await pool.query(
      'SELECT timeline_id FROM service_timeline_master_links WHERE service_id=? ORDER BY sort_order', [req.params.id]);
    const [testimonialLinks] = await pool.query(
      'SELECT testimonial_id FROM service_testimonial_links WHERE service_id=? ORDER BY sort_order', [req.params.id]);

    const svc = rows[0];
    svc.docs_required      = reqDocs.map(d => d.id);
    svc.docs_deliverable   = delDocs.map(d => d.id);
    svc.faq_master_ids     = faqLinks.map(f => f.faq_id);
    svc.process_ids        = processLinks.map(p => p.process_id);
    svc.benefit_ids        = benefitLinks.map(b => b.benefit_id);
    svc.timeline_master_ids = timelineLinks.map(t => t.timeline_id);
    svc.testimonial_ids    = testimonialLinks.map(t => t.testimonial_id);

    res.json({ success: true, data: svc });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── POST /api/services ───────────────────────────────────────
router.post('/', upload.single('image'), async (req, res) => {
  const { name, short_desc, description, price, price_usd, price_eur, category_id, subcategory_id, icon,
          is_featured, subtitle, page_title, youtube_url, rating,
          docs_required, docs_deliverable, faq_master_ids, process_ids, benefit_ids,
          timeline_master_ids, testimonial_ids } = req.body;
  if (!name || price === undefined) {
    return res.status(400).json({ success: false, message: 'name and price are required' });
  }
  const slug     = name.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '') + '-' + Date.now();
  const imageUrl = req.file ? '/uploads/services/' + req.file.filename : null;
  try {
    const [result] = await pool.query(
      `INSERT INTO services
         (name, slug, short_desc, full_desc, price, price_usd, price_eur, category_id, subcategory_id, icon,
          is_featured, subtitle, page_title, youtube_url, rating, image)
       VALUES (?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)`,
      [name, slug, short_desc||'', description||'', price,
       price_usd||null, price_eur||null,
       category_id||null, subcategory_id||null,
       icon||'fas fa-file-alt', is_featured?1:0,
       subtitle||null, page_title||null, youtube_url||null, rating||5.0, imageUrl]
    );
    const svcId = result.insertId;
    await syncDocs(svcId, docs_required, 'required');
    await syncDocs(svcId, docs_deliverable, 'deliverable');
    await syncFaqLinks(svcId, faq_master_ids);
    await syncProcessLinks(svcId, process_ids);
    await syncBenefitLinks(svcId, benefit_ids);
    await syncTimelineMasterLinks(svcId, timeline_master_ids);
    await syncTestimonialLinks(svcId, testimonial_ids);
    const [rows] = await pool.query('SELECT * FROM services WHERE id = ?', [svcId]);
    res.status(201).json({ success: true, data: rows[0], message: 'Service created' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── PUT /api/services/:id ────────────────────────────────────
router.put('/:id', upload.single('image'), async (req, res) => {
  const { name, short_desc, description, price, price_usd, price_eur, category_id, subcategory_id, icon,
          is_active, is_featured, subtitle, page_title, youtube_url, rating,
          docs_required, docs_deliverable, faq_master_ids, process_ids, benefit_ids,
          timeline_master_ids, testimonial_ids } = req.body;
  try {
    const [exist] = await pool.query('SELECT id,image FROM services WHERE id = ?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Service not found' });

    let imageUrl = undefined;
    if (req.file) {
      imageUrl = '/uploads/services/' + req.file.filename;
      // delete old image
      if (exist[0].image) {
        const oldPath = path.join(__dirname, '..', '..', 'public', exist[0].image);
        if (fs.existsSync(oldPath)) fs.unlinkSync(oldPath);
      }
    }

    await pool.query(
      `UPDATE services SET
        name          = COALESCE(?, name),
        short_desc    = COALESCE(?, short_desc),
        full_desc     = COALESCE(?, full_desc),
        price         = COALESCE(?, price),
        price_usd     = ?,
        price_eur     = ?,
        category_id   = COALESCE(?, category_id),
        subcategory_id= COALESCE(?, subcategory_id),
        icon          = COALESCE(?, icon),
        is_active     = COALESCE(?, is_active),
        is_featured   = COALESCE(?, is_featured),
        subtitle      = COALESCE(?, subtitle),
        page_title    = COALESCE(?, page_title),
        youtube_url   = COALESCE(?, youtube_url),
        rating        = COALESCE(?, rating)
        ${imageUrl !== undefined ? ', image = ?' : ''}
       WHERE id = ?`,
      imageUrl !== undefined
        ? [name, short_desc, description, price, price_usd||null, price_eur||null,
           category_id||null, subcategory_id||null,
           icon, is_active, is_featured, subtitle, page_title||null, youtube_url, rating, imageUrl, req.params.id]
        : [name, short_desc, description, price, price_usd||null, price_eur||null,
           category_id||null, subcategory_id||null,
           icon, is_active, is_featured, subtitle, page_title||null, youtube_url, rating, req.params.id]
    );

    await syncDocs(req.params.id, docs_required, 'required');
    await syncDocs(req.params.id, docs_deliverable, 'deliverable');

    await syncFaqLinks(req.params.id, faq_master_ids);
    await syncProcessLinks(req.params.id, process_ids);
    await syncBenefitLinks(req.params.id, benefit_ids);
    await syncTimelineMasterLinks(req.params.id, timeline_master_ids);
    await syncTestimonialLinks(req.params.id, testimonial_ids);

    const [rows] = await pool.query('SELECT * FROM services WHERE id = ?', [req.params.id]);
    res.json({ success: true, data: rows[0], message: 'Service updated' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── DELETE /api/services/:id ─────────────────────────────────
router.delete('/:id', async (req, res) => {
  try {
    const [exist] = await pool.query('SELECT id,image FROM services WHERE id = ?', [req.params.id]);
    if (!exist.length) return res.status(404).json({ success: false, message: 'Service not found' });
    if (exist[0].image) {
      const imgPath = path.join(__dirname, '..', '..', 'public', exist[0].image);
      if (fs.existsSync(imgPath)) fs.unlinkSync(imgPath);
    }
    await pool.query('DELETE FROM services WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Service deleted' });
  } catch (err) {
    res.status(500).json({ success: false, message: err.message });
  }
});

// ── Helpers ──────────────────────────────────────────────────
async function syncDocs(serviceId, raw, docType) {
  if (raw === undefined) return; // not sent — don't touch
  const ids = parseIds(raw);
  await pool.query(`DELETE FROM service_documents WHERE service_id=? AND doc_type=?`, [serviceId, docType]);
  if (ids.length) {
    const vals = ids.map((id, i) => [serviceId, id, docType, i]);
    await pool.query(`INSERT INTO service_documents (service_id,document_id,doc_type,sort_order) VALUES ?`, [vals]);
  }
}

async function syncFaqLinks(serviceId, raw) {
  if (raw === undefined) return;
  const ids = parseIds(raw);
  await pool.query('DELETE FROM service_faq_links WHERE service_id=?', [serviceId]);
  if (ids.length) {
    const vals = ids.map((id, i) => [serviceId, id, i]);
    await pool.query('INSERT INTO service_faq_links (service_id,faq_id,sort_order) VALUES ?', [vals]);
  }
}

async function syncProcessLinks(serviceId, raw) {
  if (raw === undefined) return;
  const ids = parseIds(raw);
  await pool.query('DELETE FROM service_process_links WHERE service_id=?', [serviceId]);
  if (ids.length) {
    const vals = ids.map((id, i) => [serviceId, id, i]);
    await pool.query('INSERT INTO service_process_links (service_id,process_id,sort_order) VALUES ?', [vals]);
  }
}

async function syncBenefitLinks(serviceId, raw) {
  if (raw === undefined) return;
  const ids = parseIds(raw);
  await pool.query('DELETE FROM service_benefit_links WHERE service_id=?', [serviceId]);
  if (ids.length) {
    const vals = ids.map((id, i) => [serviceId, id, i]);
    await pool.query('INSERT INTO service_benefit_links (service_id,benefit_id,sort_order) VALUES ?', [vals]);
  }
}

async function syncTimelineMasterLinks(serviceId, raw) {
  if (raw === undefined) return;
  const ids = parseIds(raw);
  await pool.query('DELETE FROM service_timeline_master_links WHERE service_id=?', [serviceId]);
  if (ids.length) {
    const vals = ids.map((id, i) => [serviceId, id, i]);
    await pool.query('INSERT INTO service_timeline_master_links (service_id,timeline_id,sort_order) VALUES ?', [vals]);
  }
}

async function syncTestimonialLinks(serviceId, raw) {
  if (raw === undefined) return;
  const ids = parseIds(raw);
  await pool.query('DELETE FROM service_testimonial_links WHERE service_id=?', [serviceId]);
  if (ids.length) {
    const vals = ids.map((id, i) => [serviceId, id, i]);
    await pool.query('INSERT INTO service_testimonial_links (service_id,testimonial_id,sort_order) VALUES ?', [vals]);
  }
}

function parseIds(raw) {
  if (!raw) return [];
  if (Array.isArray(raw)) return raw.map(Number).filter(Boolean);
  if (typeof raw === 'string') {
    try { const p = JSON.parse(raw); if (Array.isArray(p)) return p.map(Number).filter(Boolean); } catch {}
    return raw.split(',').map(Number).filter(Boolean);
  }
  return [];
}

module.exports = router;
