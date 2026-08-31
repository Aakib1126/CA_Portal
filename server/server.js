const express  = require('express');
const cors     = require('cors');
const path     = require('path');
const session  = require('express-session');
require('dotenv').config();

const { initDB, pool }            = require('./db/connection');
const { router: adminAuthRouter, requireAdmin } = require('./routes/admin-auth');
const { router: clientAuthRouter }              = require('./routes/client-auth');
const pagesRouter   = require('./routes/pages');
const servicesApi   = require('./routes/services');
const ordersApi     = require('./routes/orders');
const categoriesApi = require('./routes/categories');
const blogApi         = require('./routes/blog');
const testimonialsApi = require('./routes/testimonials');
const pricingApi      = require('./routes/pricing');
const subcategoriesApi  = require('./routes/subcategories');
const documentsApi      = require('./routes/documents');
const whyChooseUsApi    = require('./routes/why-choose-us');
const trustLogosApi     = require('./routes/trust-logos');
const siteSettingsApi   = require('./routes/site-settings');
const serviceExtrasApi  = require('./routes/service-extras');
const packagesApi       = require('./routes/packages');
const faqMasterApi      = require('./routes/faq-master');
const processMasterApi  = require('./routes/process-master');
const benefitsApi       = require('./routes/benefits');
const timelineMasterApi = require('./routes/timeline-master');
const legalApi          = require('./routes/legal');
const aboutApi          = require('./routes/about');
const consultsApi        = require('./routes/consults');
const consultSettingsApi = require('./routes/consult-settings');
const lawyersApi         = require('./routes/lawyers');
const cartApi     = require('./routes/cart');
const servicePricesApi  = require('./routes/service-prices');
const packagePricesApi  = require('./routes/package-prices');
const newsletterApi     = require('./routes/newsletter');
const menuApi           = require('./routes/menu');

const app  = express();
const PORT = process.env.PORT || 5000;

// ── Template engine ──────────────────────────────────────
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// ── Middleware ───────────────────────────────────────────
app.use(cors());
app.use(express.json());
app.use(express.urlencoded({ extended: true }));
app.use(session({
  secret: process.env.SESSION_SECRET || 'mfiling_admin_secret_key',
  resave: false,
  saveUninitialized: false,
  cookie: { maxAge: 8 * 60 * 60 * 1000 }, // 8 hours
}));

// ── Static files — public (but NOT /admin/index.html yet) ─
app.use('/css',      express.static(path.join(__dirname, '..', 'public', 'css')));
app.use('/js',       express.static(path.join(__dirname, '..', 'public', 'js')));
app.use('/images',   express.static(path.join(__dirname, '..', 'public', 'images')));
app.use('/uploads',  express.static(path.join(__dirname, '..', 'public', 'uploads')));
// password-tool is public (no auth needed)
app.get('/admin/password-tool', (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'admin', 'password-tool.html'));
});

// ── Client session → res.locals.authUser (must run before any route) ──
// NOTE: must NOT use the key name "client" — EJS treats a truthy data.client as
// "client-mode" compilation and skips binding the include() function, crashing templates.
app.use((req, res, next) => {
  res.locals.authUser = req.session && req.session.clientId
    ? { id: req.session.clientId, name: req.session.clientName, email: req.session.clientEmail }
    : null;
  next();
});

// ── Global locals — popularServices + siteSettings (all views) ───────
app.use(async (_req, res, next) => {
  try {
    const [[popularRows], [settingRows]] = await Promise.all([
      pool.query('SELECT name, slug FROM services WHERE is_featured = 1 AND is_active = 1 ORDER BY id LIMIT 6'),
      pool.query('SELECT setting_key, setting_value FROM site_settings'),
    ]);
    res.locals.popularServices = popularRows;
    const s = {};
    settingRows.forEach(r => { s[r.setting_key] = r.setting_value; });
    res.locals.siteSettings = s;
  } catch (_e) {
    res.locals.popularServices = [];
    res.locals.siteSettings = {};
  }
  next();
});

// ── Client auth + page routes ─────────────────────────────
app.use('/', clientAuthRouter);

// ── Admin auth routes (login / logout / profile) ──────────
app.use('/admin', adminAuthRouter);

// ── Admin panel (protected) ───────────────────────────────
app.get('/admin', requireAdmin, (_req, res) => {
  res.sendFile(path.join(__dirname, '..', 'public', 'admin', 'index.html'));
});

// ── Frontend page routes ─────────────────────────────────
app.use('/', pagesRouter);

// ── API routes ───────────────────────────────────────────
app.use('/api/services',   servicesApi);
app.use('/api/orders',     ordersApi);
app.use('/api/categories', categoriesApi);
app.use('/api/blog',         blogApi);
app.use('/api/testimonials', testimonialsApi);
app.use('/api/pricing',      pricingApi);
app.use('/api/subcategories',  subcategoriesApi);
app.use('/api/documents',      documentsApi);
app.use('/api/why-choose-us',  whyChooseUsApi);
app.use('/api/trust-logos',    trustLogosApi);
app.use('/api/site-settings',  siteSettingsApi);
app.use('/api/service-extras', serviceExtrasApi);
app.use('/api/packages',       packagesApi);
app.use('/api/faq-master',     faqMasterApi);
app.use('/api/process-master', processMasterApi);
app.use('/api/benefits',        benefitsApi);
app.use('/api/timeline-master', timelineMasterApi);
app.use('/api/legal',          legalApi);
app.use('/api/about',          aboutApi);
app.use('/api/service-prices', servicePricesApi);
app.use('/api/package-prices', packagePricesApi);
app.use('/api/cart',           cartApi);
app.use('/api/lawyers',           lawyersApi);
app.use('/api/consults',          consultsApi);
app.use('/api/consult-settings',  consultSettingsApi);
app.use('/api/newsletter',        newsletterApi);
app.use('/api/menu',              menuApi);


// ── Health check ─────────────────────────────────────────
app.get('/api/health', (_req, res) =>
  res.json({ status: 'ok', timestamp: new Date().toISOString() })
);

// ── 404 & Error ──────────────────────────────────────────
app.use((_req, res) => res.status(404).render('error', { code: 404, message: 'Page not found' }));
app.use((err, _req, res, _next) => {
  console.error(err.stack);
  res.status(500).render('error', { code: 500, message: 'Internal server error' });
});

// ── Boot ─────────────────────────────────────────────────
initDB().then(() => {
  app.listen(PORT, () => {
    console.log(`🚀  Server: http://localhost:${PORT}`);
    console.log(`📊  Admin:  http://localhost:${PORT}/admin`);
  });
}).catch(err => { console.error('DB init failed:', err.message); process.exit(1); });

// initDB()
//   .then(() => {
//     console.log("DB Connected ✅");
//   })
//   .catch(err => {
//     console.error("DB Error:", err.message);
//   });

// app.listen(PORT, "0.0.0.0", () => {
//   console.log("Server running on port " + PORT);
// });
