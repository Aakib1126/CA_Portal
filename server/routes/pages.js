const express   = require('express');
const router    = express.Router();
const { pool }  = require('../db/connection');
const { sendOTP } = require('../utils/mailer');

// ── Helpers ──────────────────────────────────────────────
async function getNav() {
  const [cats]   = await pool.query('SELECT * FROM categories WHERE is_active=1 AND show_in_nav=1 ORDER BY sort_order');
  const [subcats] = await pool.query('SELECT * FROM subcategories WHERE is_active=1 AND show_in_nav=1 ORDER BY category_id, sort_order');
  const [svcs]   = await pool.query('SELECT id,name,slug,category_id,subcategory_id FROM services WHERE is_active=1 AND show_in_nav=1 ORDER BY sort_order, name LIMIT 200');

  // Attach services to subcategories and categories
  subcats.forEach(sub => {
    sub.services = svcs.filter(s => s.subcategory_id === sub.id);
  });
  cats.forEach(cat => {
    cat.subcats = subcats.filter(s => s.category_id === cat.id);
    // services without a subcategory (direct category assignment)
    cat.services = svcs.filter(s => s.category_id === cat.id && !s.subcategory_id);
  });
  return cats;
}

// ── HOME ─────────────────────────────────────────────────
router.get('/', async (req, res) => {
  try {
    const nav            = await getNav();
    const [cats]         = await pool.query('SELECT * FROM categories WHERE is_active=1 ORDER BY sort_order');
    const [featured]     = await pool.query('SELECT s.*,c.name AS cat_name FROM services s LEFT JOIN categories c ON s.category_id=c.id WHERE s.is_featured=1 AND s.is_active=1 LIMIT 6');
    const [plans]        = await pool.query('SELECT * FROM pricing_plans WHERE is_active=1 ORDER BY sort_order');
    const [testimonials] = await pool.query('SELECT * FROM testimonials WHERE is_active=1');
    const [blogs]        = await pool.query('SELECT * FROM blog_posts WHERE is_published=1 ORDER BY published_at DESC LIMIT 3');
    const [services]     = await pool.query('SELECT * FROM services WHERE is_active=1 LIMIT 6');
    const [whyUs]        = await pool.query('SELECT * FROM why_choose_us WHERE is_active=1 ORDER BY sort_order');
    const [trustLogos]   = await pool.query('SELECT * FROM trust_logos WHERE is_active=1 ORDER BY sort_order');
    const [packages]     = await pool.query(
      `SELECT p.*, c.name AS cat_name, c.color AS cat_color,
              (SELECT COUNT(*) FROM package_services ps WHERE ps.package_id=p.id) AS service_count
       FROM packages p LEFT JOIN categories c ON p.category_id=c.id
       WHERE p.is_active=1 ORDER BY p.is_featured DESC, p.sort_order LIMIT 6`
    );
    plans.forEach(p => { if (p.features) p.features = JSON.parse(p.features); });
    res.render('index', { title: 'CA Office Automation – Business Registration & Compliance Services in India', nav, cats, featured, plans, testimonials, blogs, services, whyUs, trustLogos, packages, page: 'home' });
  } catch (err) {
    console.error(err);
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── SERVICES LIST ─────────────────────────────────────────
router.get('/services', async (req, res) => {
  try {
    const nav  = await getNav();
    const [[cats], [subcats], [svcs]] = await Promise.all([
      pool.query('SELECT * FROM categories WHERE is_active=1 ORDER BY sort_order'),
      pool.query('SELECT * FROM subcategories WHERE is_active=1 ORDER BY sort_order, name'),
      pool.query('SELECT s.*,c.name AS cat_name,c.color AS cat_color FROM services s LEFT JOIN categories c ON s.category_id=c.id WHERE s.is_active=1 ORDER BY c.sort_order,s.sort_order,s.name'),
    ]);
    const grouped = {};
    cats.forEach(c => { grouped[c.id] = { ...c, subcatGroups: [], noSubItems: [] }; });
    subcats.forEach(sub => {
      if (grouped[sub.category_id]) grouped[sub.category_id].subcatGroups.push({ ...sub, items: [] });
    });
    svcs.forEach(s => {
      if (!grouped[s.category_id]) return;
      const subGroup = s.subcategory_id && grouped[s.category_id].subcatGroups.find(sg => sg.id === s.subcategory_id);
      if (subGroup) subGroup.items.push(s);
      else grouped[s.category_id].noSubItems.push(s);
    });
    const ss = res.locals.siteSettings || {};
    res.render('services', { title: (ss.svcp_title || 'Our Services') + ' – CA Office Automation', nav, cats, subcats, grouped, page: 'services' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── SERVICE DETAIL ────────────────────────────────────────
router.get('/services/:slug', async (req, res) => {
  try {
    const nav = await getNav();
    const [[svc]] = await pool.query(
      'SELECT s.*,c.name AS cat_name,c.slug AS cat_slug,c.color AS cat_color FROM services s LEFT JOIN categories c ON s.category_id=c.id WHERE s.slug=? AND s.is_active=1',
      [req.params.slug]
    );
    if (!svc) return res.status(404).render('error', { code: 404, message: 'Service not found' });
    const [related]   = await pool.query(
      'SELECT * FROM services WHERE category_id=? AND id!=? AND is_active=1 LIMIT 4',
      [svc.category_id, svc.id]
    );
    const [timeline]     = await pool.query('SELECT * FROM service_timeline WHERE service_id=? ORDER BY step_number', [svc.id]);
    const [faqs]         = await pool.query('SELECT * FROM service_faqs WHERE service_id=? ORDER BY sort_order', [svc.id]);
    const [docsRequired] = await pool.query(
      `SELECT dm.* FROM document_master dm JOIN service_documents sd ON dm.id=sd.document_id
       WHERE sd.service_id=? AND sd.doc_type='required' ORDER BY sd.sort_order`, [svc.id]);
    const [docsDeliverable] = await pool.query(
      `SELECT dm.* FROM document_master dm JOIN service_documents sd ON dm.id=sd.document_id
       WHERE sd.service_id=? AND sd.doc_type='deliverable' ORDER BY sd.sort_order`, [svc.id]);
    const [documents]    = await pool.query('SELECT dm.* FROM document_master dm JOIN service_documents sd ON dm.id=sd.document_id WHERE sd.service_id=? ORDER BY sd.sort_order', [svc.id]);
    const [variants]     = await pool.query('SELECT * FROM service_variants WHERE service_id=? ORDER BY sort_order', [svc.id]);
    const [videos]       = await pool.query('SELECT * FROM service_videos WHERE service_id=? ORDER BY sort_order', [svc.id]);
    const [faqsMaster]   = await pool.query(
      `SELECT fm.* FROM faq_master fm JOIN service_faq_links fl ON fm.id=fl.faq_id
       WHERE fl.service_id=? ORDER BY fl.sort_order`, [svc.id]);
    const [processMaster] = await pool.query(
      `SELECT pm.* FROM process_master pm JOIN service_process_links pl ON pm.id=pl.process_id
       WHERE pl.service_id=? ORDER BY pl.sort_order`, [svc.id]);
    const [benefits]     = await pool.query(
      `SELECT bm.* FROM benefit_master bm JOIN service_benefit_links bl ON bm.id=bl.benefit_id
       WHERE bl.service_id=? ORDER BY bl.sort_order`, [svc.id]);
    const [timelineMaster] = await pool.query(
      `SELECT tm.* FROM timeline_master tm JOIN service_timeline_master_links tl ON tm.id=tl.timeline_id
       WHERE tl.service_id=? ORDER BY tl.sort_order`, [svc.id]);
    const [testimonialsLinked] = await pool.query(
      `SELECT t.* FROM testimonials t JOIN service_testimonial_links sl ON t.id=sl.testimonial_id
       WHERE sl.service_id=? AND t.is_active=1 ORDER BY sl.sort_order`, [svc.id]);
    const [relatedPackages] = await pool.query(
      `SELECT p.id, p.name, p.slug, p.short_desc, p.price, p.image,
              (SELECT COUNT(*) FROM package_services ps2 WHERE ps2.package_id=p.id) AS service_count
       FROM packages p
       WHERE p.is_active = 1 AND (
         p.id IN (SELECT package_id FROM package_services WHERE service_id = ?)
         OR p.category_id = ?
       )
       ORDER BY p.is_featured DESC, p.sort_order, p.id LIMIT 3`,
      [svc.id, svc.category_id]);
    const [relatedBlogs] = await pool.query(
      `SELECT id, title, slug, excerpt, image, author, published_at
       FROM blog_posts
       WHERE is_published = 1
       ORDER BY published_at DESC LIMIT 3`);
    variants.forEach(v => { try { v.features = JSON.parse(v.features || '[]'); } catch { v.features = []; } });
    res.render('service-detail', { title: `${svc.name} – CA Office Automation`, nav, svc, related, timeline, faqs, documents, docsRequired, docsDeliverable, variants, videos, faqsMaster, processMaster, benefits, timelineMaster, testimonialsLinked, relatedPackages, relatedBlogs, page: 'services' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── PACKAGES LIST ─────────────────────────────────────────
router.get('/packages', async (req, res) => {
  try {
    const nav  = await getNav();
    const [cats] = await pool.query('SELECT * FROM categories WHERE is_active=1 ORDER BY sort_order');
    const [pkgs] = await pool.query(
      `SELECT p.*, c.name AS cat_name,
              (SELECT COUNT(*) FROM package_services ps WHERE ps.package_id=p.id) AS service_count
       FROM packages p LEFT JOIN categories c ON p.category_id=c.id
       WHERE p.is_active=1 ORDER BY p.sort_order, p.id`
    );
    const grouped = {};
    cats.forEach(c => { grouped[c.id] = { ...c, items: [] }; });
    const ungrouped = [];
    pkgs.forEach(p => {
      if (p.category_id && grouped[p.category_id]) grouped[p.category_id].items.push(p);
      else ungrouped.push(p);
    });
    res.render('packages', { title: 'Service Packages – CA Office Automation', nav, cats, grouped, ungrouped, pkgs, page: 'packages' });
  } catch (err) { res.status(500).render('error', { code: 500, message: err.message }); }
});

// ── PACKAGE DETAIL ─────────────────────────────────────────
router.get('/packages/:slug', async (req, res) => {
  try {
    const nav = await getNav();
    const [[pkg]] = await pool.query(
      `SELECT p.*, c.name AS cat_name, c.slug AS cat_slug FROM packages p
       LEFT JOIN categories c ON p.category_id=c.id WHERE p.slug=? AND p.is_active=1`,
      [req.params.slug]
    );
    if (!pkg) return res.status(404).render('error', { code: 404, message: 'Package not found' });
    const [services] = await pool.query(
      `SELECT s.id,s.name,s.slug,s.short_desc,s.price,s.icon,s.image FROM services s
       JOIN package_services ps ON s.id=ps.service_id
       WHERE ps.package_id=? ORDER BY ps.sort_order`, [pkg.id]
    );
    const [related] = await pool.query(
      `SELECT p.*, (SELECT COUNT(*) FROM package_services ps WHERE ps.package_id=p.id) AS service_count
       FROM packages p WHERE p.category_id=? AND p.id!=? AND p.is_active=1 LIMIT 3`,
      [pkg.category_id || 0, pkg.id]
    );
    res.render('package-detail', { title: `${pkg.name} – CA Office Automation`, nav, pkg, services, related, page: 'packages' });
  } catch (err) { res.status(500).render('error', { code: 500, message: err.message }); }
});

// ── PRICING ───────────────────────────────────────────────
router.get('/pricing', async (req, res) => {
  try {
    const nav    = await getNav();
    const [plans] = await pool.query('SELECT * FROM pricing_plans WHERE is_active=1 ORDER BY sort_order');
    plans.forEach(p => { if (p.features) p.features = JSON.parse(p.features); });
    const [svcs] = await pool.query('SELECT name,price FROM services WHERE is_active=1 ORDER BY price LIMIT 12');
    res.render('pricing', { title: 'Pricing – CA Office Automation', nav, plans, svcs, page: 'pricing' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── CONTACT ───────────────────────────────────────────────
router.get('/contact', async (req, res) => {
  try {
    const nav    = await getNav();
    const [svcs] = await pool.query('SELECT id,name FROM services WHERE is_active=1 ORDER BY name');
    res.render('contact', { title: 'Contact Us – CA Office Automation', nav, svcs, success: false, page: 'contact' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

router.post('/contact', async (req, res) => {
  try {
    const nav    = await getNav();
    const [svcs] = await pool.query('SELECT id,name FROM services WHERE is_active=1 ORDER BY name');
    const { name, email, phone, service_id, message } = req.body;
    if (!name || !email) return res.render('contact', { title: 'Contact Us – CA Office Automation', nav, svcs, success: false, error: 'Name and email are required.', page: 'contact' });
    await pool.query('INSERT INTO orders (name,email,phone,service_id,message) VALUES (?,?,?,?,?)',
      [name, email, phone || null, service_id || null, message || '']);
    res.render('contact', { title: 'Contact Us – CA Office Automation', nav, svcs, success: true, page: 'contact' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── ABOUT ─────────────────────────────────────────────────
router.get('/about', async (req, res) => {
  try {
    const nav = await getNav();
    const [settingRows] = await pool.query('SELECT `key`,`value` FROM about_settings');
    const about = {};
    settingRows.forEach(r => { about[r.key] = r.value; });
    const [team]  = await pool.query('SELECT * FROM team_members WHERE is_active=1 ORDER BY sort_order, id');
    const [whyUs] = await pool.query('SELECT * FROM why_choose_us WHERE is_active=1 ORDER BY sort_order');
    res.render('about', { title: 'About Us – CA Office Automation', nav, about, team, whyUs, page: 'about' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── TALK TO LAWYER ────────────────────────────────────────
router.get('/talk-to-lawyer', async (req, res) => {
  try {
    const nav     = await getNav();
    const [lawyers] = await pool.query('SELECT * FROM lawyers WHERE is_active=1');
    const [svcs]  = await pool.query('SELECT id,name FROM services WHERE is_active=1 ORDER BY name');
    res.render('talk-to-lawyer', { title: 'Talk to a Lawyer – CA Office Automation', nav, lawyers, svcs, success: false, page: 'lawyers' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

router.post('/talk-to-lawyer', async (req, res) => {
  try {
    const nav     = await getNav();
    const [lawyers] = await pool.query('SELECT * FROM lawyers WHERE is_active=1');
    const [svcs]  = await pool.query('SELECT id,name FROM services WHERE is_active=1 ORDER BY name');
    const { name, email, phone, message } = req.body;
    if (!name || !email) return res.render('talk-to-lawyer', { title: 'Talk to a Lawyer – CA Office Automation', nav, lawyers, svcs, success: false, error: 'Name and email are required.', page: 'lawyers' });
    await pool.query('INSERT INTO orders (name,email,phone,message) VALUES (?,?,?,?)',
      [name, email, phone || null, `[Lawyer Consultation] ${message || ''}`]);
    res.render('talk-to-lawyer', { title: 'Talk to a Lawyer – CA Office Automation', nav, lawyers, svcs, success: true, page: 'lawyers' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});


// ── LAWYERS ───────────────────────────────────────────────
router.get('/lawyers', async (req, res) => {
  try {
    const nav     = await getNav();
    const [lawyers] = await pool.query('SELECT * FROM lawyers WHERE is_active=1');
    res.render('lawyers', { title: 'Our Experts – CA Office Automation', nav, lawyers, page: 'lawyers' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── BLOG ──────────────────────────────────────────────────
router.get('/blog', async (req, res) => {
  try {
    const nav    = await getNav();
    const [posts] = await pool.query('SELECT * FROM blog_posts WHERE is_published=1 ORDER BY published_at DESC');
    const cats   = [...new Set(posts.map(p => p.category_tag).filter(Boolean))];
    res.render('blog', { title: 'Blog – CA Office Automation', nav, posts, cats, page: 'blog' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── BLOG DETAIL ──────────────────────────────────────────
router.get('/blog/:slug', async (req, res) => {
  try {
    const nav = await getNav();
    const [rows] = await pool.query('SELECT * FROM blog_posts WHERE slug=? AND is_published=1', [req.params.slug]);
    if (!rows.length) return res.status(404).render('error', { code: 404, message: 'Blog post not found' });
    const post = rows[0];
    const [related] = await pool.query(
      'SELECT * FROM blog_posts WHERE is_published=1 AND id<>? ORDER BY published_at DESC LIMIT 3',
      [post.id]
    );
    res.render('blog-detail', { title: post.title + ' – CA Office Automation', nav, post, related, page: 'blog' });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

// ── POLICY PAGES ─────────────────────────────────────────
async function renderPolicy(req, res, slug) {
  try {
    const nav = await getNav();
    const [[page]] = await pool.query('SELECT * FROM legal_pages WHERE slug=?', [slug]);
    if (!page) return res.status(404).render('error', { code: 404, message: 'Page not found' });
    res.render('policy', { title: `${page.title} – CA Office Automation`, nav, page, page_key: slug });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
}
router.get('/privacy', (req, res) => renderPolicy(req, res, 'privacy'));
router.get('/terms',   (req, res) => renderPolicy(req, res, 'terms'));
router.get('/refund',  (req, res) => renderPolicy(req, res, 'refund'));

// ── CONSULT ───────────────────────────────────────────────
async function getConsultPageData() {
  const [settingRows] = await pool.query('SELECT setting_key, setting_value FROM consult_page_settings');
  const consultSettings = {};
  settingRows.forEach(r => { consultSettings[r.setting_key] = r.setting_value; });

  const selIds = (consultSettings.selected_expert_ids || '').split(',').map(s => parseInt(s)).filter(Boolean);
  let experts;
  if (selIds.length) {
    const placeholders = selIds.map(() => '?').join(',');
    [experts] = await pool.query(
      `SELECT id, name, designation, specialization, experience, initials, color FROM lawyers WHERE is_active=1 AND id IN (${placeholders}) ORDER BY sort_order, id`,
      selIds
    );
  } else {
    [experts] = await pool.query('SELECT id, name, designation, specialization, experience, initials, color FROM lawyers WHERE is_active=1 ORDER BY sort_order, id');
  }

  const [[services], [consultFields]] = await Promise.all([
    pool.query('SELECT id, name FROM services WHERE is_active=1 ORDER BY name'),
    pool.query('SELECT * FROM consult_form_fields ORDER BY sort_order'),
  ]);
  return { experts, services, consultSettings, consultFields };
}

router.get('/consult', async (req, res) => {
  try {
    const nav = await getNav();
    const pageData = await getConsultPageData();
    res.render('consult', {
      title: (pageData.consultSettings.hero_title || 'Book Free Consultation') + ' – CA Office Automation',
      nav, ...pageData,
      step: req.query.step || null,
      email: req.session.consultPending ? req.session.consultPending.email : (req.query.email || ''),
      error: null,
      formData: {}
    });
  } catch (err) { res.status(500).render('error', { code: 500, message: err.message }); }
});

router.post('/consult/send-otp', async (req, res) => {
  try {
    const { name, email, phone, expert_id, service_id, message } = req.body;
    const pageData = await getConsultPageData();
    const nav = await getNav();
    if (!name || !email) {
      return res.render('consult', {
        title: 'Book Free Consultation – CA Office Automation', nav, ...pageData,
        step: null, email, error: 'Name and email are required.', formData: { name, email, phone, expert_id, service_id, message }
      });
    }

    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    req.session.consultPending = { name, email, phone, expert_id, service_id, message, otp };

    await sendOTP(email, otp, name);

    res.render('consult', {
      title: 'Verify OTP – CA Office Automation', nav, ...pageData,
      step: 'verify', email,
      error: null, formData: {}
    });
  } catch (err) { res.status(500).render('error', { code: 500, message: err.message }); }
});

router.post('/consult/verify-otp', async (req, res) => {
  try {
    const { otp, email } = req.body;
    const pending = req.session.consultPending;
    if (!pending || pending.email !== email) {
      return res.redirect('/consult?error=session_expired');
    }
    if (pending.otp !== otp) {
      const nav = await getNav();
      const pageData = await getConsultPageData();
      return res.render('consult', {
        title: 'Verify OTP – CA Office Automation', nav, ...pageData,
        step: 'verify', email,
        error: 'Invalid OTP. Please try again.', formData: {}
      });
    }

    // OTP correct — insert into DB
    const { name, email: em, phone, expert_id, service_id, message } = pending;
    const [result] = await pool.query(
      `INSERT INTO consults (name,email,phone,expert_id,service_id,message,otp_verified,status) VALUES (?,?,?,?,?,?,1,'pending')`,
      [name, em, phone || null, expert_id || null, service_id || null, message || '']
    );

    delete req.session.consultPending;
    // Keep consultPendingVerified so the page can show success
    req.session.consultPendingVerified = true;

    res.redirect('/consult/done');
  } catch (err) { res.status(500).render('error', { code: 500, message: err.message }); }
});

router.get('/consult/done', async (req, res) => {
  const nav = await getNav();
  const verified = !!req.session.consultPendingVerified;
  if (!verified) return res.redirect('/consult');
  delete req.session.consultPendingVerified;
  const pageData = await getConsultPageData();
  res.render('consult', {
    title: 'Consultation Submitted – CA Office Automation', nav, ...pageData,
    step: 'done', email: '', error: null, formData: {}
  });
});

router.post('/consult/resend-otp', async (req, res) => {
  try {
  const { email } = req.body;
  if (!email) return res.redirect('/consult');
  const pending = req.session.consultPending;
  if (pending && pending.email === email) {
    const otp = Math.floor(100000 + Math.random() * 900000).toString();
    pending.otp = otp;
    await sendOTP(email, otp, pending.name);
  }
  res.redirect(`/consult?step=verify&email=${encodeURIComponent(email)}`);
  } catch (err) { res.redirect('/consult'); }
});

// ── CART ──────────────────────────────────────────────────
router.get('/cart', async (req, res) => {
  try {
    const nav = await getNav();
    res.render('cart', { title: 'Your Cart – CA Office Automation', nav, page: '' });
  } catch (err) { res.status(500).render('error', { code: 500, message: err.message }); }
});

// ── PAYMENT (dummy) ───────────────────────────────────────
router.get('/payment', async (req, res) => {
  try {
    const nav = await getNav();
    res.render('payment', { title: 'Payment – CA Office Automation', nav, page: '' });
  } catch (err) { res.status(500).render('error', { code: 500, message: err.message }); }
});

// ── ADMIN DASHBOARD ───────────────────────────────────────
router.get('/admin', (req, res) => {
  res.sendFile(require('path').join(__dirname, '..', '..', 'public', 'admin', 'index.html'));
});

// ── INVOICE ───────────────────────────────────────────────
router.get('/invoice/:orderId', async (req, res) => {
  const orderId  = parseInt(req.params.orderId);
  const isAdmin  = !!req.session.adminId;
  const clientId = req.session.clientId || null;

  if (!isAdmin && !clientId) return res.redirect('/login');

  try {
    const [[invoice]] = await pool.query(
      'SELECT * FROM invoices WHERE order_id=?', [orderId]
    );
    if (!invoice || invoice.payment_status !== 'paid')
      return res.status(403).render('error', { code: 403, message: 'Invoice not available — payment has not been marked as Paid yet.' });

    const [[order]] = await pool.query(`
      SELECT o.*, s.name AS service_name
      FROM orders o LEFT JOIN services s ON o.service_id = s.id
      WHERE o.id = ?`, [orderId]);

    if (!order) return res.status(404).render('error', { code: 404, message: 'Order not found' });
    if (!isAdmin && order.client_id !== clientId)
      return res.status(403).render('error', { code: 403, message: 'Access denied' });

    const [items] = await pool.query('SELECT * FROM order_items WHERE order_id=? ORDER BY id', [orderId]);

    const [settingRows] = await pool.query(
      "SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN ('site_name','site_tagline','phone','email','address')"
    );
    const settings = {};
    settingRows.forEach(r => { settings[r.setting_key] = r.setting_value; });

    const year      = new Date(invoice.created_at).getFullYear();
    const invoiceNo = `INV-${year}-${String(invoice.id).padStart(5, '0')}`;

    res.render('invoice', { order, items, settings, invoiceNo });
  } catch (err) {
    res.status(500).render('error', { code: 500, message: err.message });
  }
});

module.exports = router;
