const mysql = require('mysql2/promise');
require('dotenv').config();

const pool = mysql.createPool({
  host: process.env.DB_HOST || 'localhost',
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'mfiling',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0,
});

async function initDB() {
  const conn = await pool.getConnection();
  try {
    // ── Tables ──────────────────────────────────────────
    await conn.query(`
      CREATE TABLE IF NOT EXISTS categories (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(100) NOT NULL,
        slug        VARCHAR(100) NOT NULL UNIQUE,
        icon        VARCHAR(80)  DEFAULT 'fas fa-folder',
        color       VARCHAR(30)  DEFAULT '#1a3c8f',
        description TEXT,
        sort_order  INT          DEFAULT 0,
        is_active   TINYINT(1)   DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS services (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        category_id   INT,
        name          VARCHAR(150) NOT NULL,
        slug          VARCHAR(150) NOT NULL UNIQUE,
        short_desc    VARCHAR(255),
        full_desc     TEXT,
        price         DECIMAL(10,2) NOT NULL DEFAULT 0,
        icon          VARCHAR(80)   DEFAULT 'fas fa-file-alt',
        is_active     TINYINT(1)    DEFAULT 1,
        is_featured   TINYINT(1)    DEFAULT 0,
        created_at    TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS orders (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(120)  NOT NULL,
        email       VARCHAR(160)  NOT NULL,
        phone       VARCHAR(30),
        service_id  INT,
        message     TEXT,
        status      ENUM('pending','processing','completed','cancelled') DEFAULT 'pending',
        created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS pricing_plans (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(80)  NOT NULL,
        price       DECIMAL(10,2) NOT NULL,
        period      VARCHAR(20)  DEFAULT 'year',
        features    JSON,
        is_popular  TINYINT(1)   DEFAULT 0,
        is_active   TINYINT(1)   DEFAULT 1,
        sort_order  INT          DEFAULT 0
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS testimonials (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(120) NOT NULL,
        role        VARCHAR(120),
        company     VARCHAR(120),
        review      TEXT         NOT NULL,
        rating      TINYINT      DEFAULT 5,
        initials    VARCHAR(4),
        color       VARCHAR(20)  DEFAULT '#1a3c8f',
        is_active   TINYINT(1)   DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS blog_posts (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        title         VARCHAR(200)  NOT NULL,
        slug          VARCHAR(200)  NOT NULL UNIQUE,
        excerpt       VARCHAR(400),
        content       TEXT,
        category_tag  VARCHAR(80),
        author        VARCHAR(100)  DEFAULT 'MFiling Team',
        published_at  TIMESTAMP     DEFAULT CURRENT_TIMESTAMP,
        is_published  TINYINT(1)    DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS lawyers (
        id             INT AUTO_INCREMENT PRIMARY KEY,
        name           VARCHAR(120) NOT NULL,
        designation    VARCHAR(120),
        specialization VARCHAR(200),
        experience     INT DEFAULT 0,
        bio            TEXT,
        initials       VARCHAR(4),
        color          VARCHAR(20) DEFAULT '#1a3c8f',
        sort_order     INT         DEFAULT 0,
        is_active      TINYINT(1)  DEFAULT 1
      )`);

    // safe migration for existing installations
    await conn.query(`ALTER TABLE lawyers ADD COLUMN IF NOT EXISTS sort_order INT DEFAULT 0`).catch(()=>{});

    await conn.query(`
      CREATE TABLE IF NOT EXISTS consults (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        name          VARCHAR(150) NOT NULL,
        email         VARCHAR(160) NOT NULL,
        phone         VARCHAR(30),
        expert_id     INT,
        service_id    INT,
        message       TEXT,
        otp           VARCHAR(10),
        otp_verified  TINYINT(1) DEFAULT 0,
        status        ENUM('pending','replied','closed') DEFAULT 'pending',
        created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (expert_id)  REFERENCES lawyers(id)  ON DELETE SET NULL,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS subcategories (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        category_id INT NOT NULL,
        name        VARCHAR(150) NOT NULL,
        slug        VARCHAR(150) NOT NULL UNIQUE,
        icon        VARCHAR(80)  DEFAULT 'fas fa-folder',
        sort_order  INT          DEFAULT 0,
        is_active   TINYINT(1)   DEFAULT 1,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_timeline (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        service_id  INT NOT NULL,
        step_number INT          DEFAULT 1,
        title       VARCHAR(200) NOT NULL,
        description TEXT,
        duration    VARCHAR(60),
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_faqs (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        service_id  INT NOT NULL,
        question    VARCHAR(400) NOT NULL,
        answer      TEXT,
        sort_order  INT          DEFAULT 0,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS document_master (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(200) NOT NULL,
        description VARCHAR(300),
        icon        VARCHAR(80)  DEFAULT 'fas fa-file-alt',
        is_active   TINYINT(1)   DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_documents (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        service_id  INT NOT NULL,
        document_id INT NOT NULL,
        sort_order  INT DEFAULT 0,
        FOREIGN KEY (service_id)  REFERENCES services(id) ON DELETE CASCADE,
        FOREIGN KEY (document_id) REFERENCES document_master(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_videos (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        service_id  INT NOT NULL,
        title       VARCHAR(200),
        url         VARCHAR(500) NOT NULL,
        sort_order  INT DEFAULT 0,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_variants (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        service_id  INT NOT NULL,
        name        VARCHAR(150) NOT NULL,
        price       DECIMAL(10,2) DEFAULT 0,
        features    JSON,
        is_popular  TINYINT(1)    DEFAULT 0,
        sort_order  INT           DEFAULT 0,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS why_choose_us (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        icon        VARCHAR(80)  DEFAULT 'fas fa-star',
        title       VARCHAR(150) NOT NULL,
        description TEXT,
        sort_order  INT          DEFAULT 0,
        is_active   TINYINT(1)   DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS trust_logos (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(120) NOT NULL,
        image       VARCHAR(300),
        sort_order  INT          DEFAULT 0,
        is_active   TINYINT(1)   DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS site_settings (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        setting_key   VARCHAR(100) NOT NULL UNIQUE,
        setting_value TEXT
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS packages (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        name        VARCHAR(200) NOT NULL,
        slug        VARCHAR(200) NOT NULL UNIQUE,
        short_desc  VARCHAR(400),
        description TEXT,
        price       DECIMAL(10,2) NOT NULL DEFAULT 0,
        category_id INT,
        image       VARCHAR(300),
        is_active   TINYINT(1) DEFAULT 1,
        is_featured TINYINT(1) DEFAULT 0,
        sort_order  INT DEFAULT 0,
        created_at  TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (category_id) REFERENCES categories(id) ON DELETE SET NULL
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS package_services (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        package_id INT NOT NULL,
        service_id INT NOT NULL,
        sort_order INT DEFAULT 0,
        FOREIGN KEY (package_id) REFERENCES packages(id)  ON DELETE CASCADE,
        FOREIGN KEY (service_id) REFERENCES services(id)  ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS faq_master (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        question   VARCHAR(500) NOT NULL,
        answer     TEXT NOT NULL,
        category   VARCHAR(100),
        sort_order INT DEFAULT 0,
        is_active  TINYINT(1) DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_faq_links (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        service_id INT NOT NULL,
        faq_id     INT NOT NULL,
        sort_order INT DEFAULT 0,
        FOREIGN KEY (service_id) REFERENCES services(id)    ON DELETE CASCADE,
        FOREIGN KEY (faq_id)     REFERENCES faq_master(id)  ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS process_master (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        step_number INT DEFAULT 1,
        title       VARCHAR(200) NOT NULL,
        description TEXT,
        duration    VARCHAR(80),
        icon        VARCHAR(80) DEFAULT 'fas fa-circle',
        sort_order  INT DEFAULT 0,
        is_active   TINYINT(1) DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_process_links (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        service_id INT NOT NULL,
        process_id INT NOT NULL,
        sort_order INT DEFAULT 0,
        FOREIGN KEY (service_id)  REFERENCES services(id)       ON DELETE CASCADE,
        FOREIGN KEY (process_id)  REFERENCES process_master(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS benefit_master (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        icon        VARCHAR(80) DEFAULT 'fas fa-check-circle',
        title       VARCHAR(200) NOT NULL,
        description VARCHAR(400),
        sort_order  INT DEFAULT 0,
        is_active   TINYINT(1) DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_benefit_links (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        service_id INT NOT NULL,
        benefit_id INT NOT NULL,
        sort_order INT DEFAULT 0,
        FOREIGN KEY (service_id)  REFERENCES services(id)       ON DELETE CASCADE,
        FOREIGN KEY (benefit_id)  REFERENCES benefit_master(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS legal_pages (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        slug       VARCHAR(80)  NOT NULL UNIQUE,
        title      VARCHAR(200) NOT NULL,
        content    LONGTEXT,
        updated_at TIMESTAMP    DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )`);

    // Seed default legal pages if empty
    const [[{lpCnt}]] = await conn.query('SELECT COUNT(*) AS lpCnt FROM legal_pages');
    if (lpCnt === 0) {
      await conn.query(`INSERT INTO legal_pages (slug, title, content) VALUES
        ('terms', 'Terms of Service', '<h2>Terms of Service</h2><p>Welcome to MFiling. By accessing or using our services, you agree to be bound by these Terms of Service.</p><h3>1. Services</h3><p>MFiling provides business registration, compliance, GST, trademark, and related services through its online platform.</p><h3>2. User Obligations</h3><p>You agree to provide accurate and complete information when using our services. You are responsible for maintaining the confidentiality of your account credentials.</p><h3>3. Payments</h3><p>All fees are payable in advance. Government fees, if applicable, are included in the quoted price unless stated otherwise.</p><h3>4. Refunds</h3><p>Refunds are subject to our Refund Policy. Please review it before making a purchase.</p><h3>5. Limitation of Liability</h3><p>MFiling shall not be liable for any indirect, incidental, or consequential damages arising from the use of our services.</p><h3>6. Governing Law</h3><p>These terms are governed by the laws of India. Any disputes shall be subject to the jurisdiction of courts in India.</p><p><em>Last updated: January 2025</em></p>'),
        ('privacy', 'Privacy Policy', '<h2>Privacy Policy</h2><p>MFiling is committed to protecting your personal information. This policy explains how we collect, use, and safeguard your data.</p><h3>1. Information We Collect</h3><p>We collect personal information such as name, email, phone number, PAN, Aadhaar, and other documents required to complete your service requests.</p><h3>2. How We Use Your Information</h3><p>Your information is used solely to provide the requested services, communicate with you, and comply with legal obligations. We do not sell your data to third parties.</p><h3>3. Data Security</h3><p>We use bank-grade encryption and secure servers to protect your data. Access is restricted to authorised personnel only.</p><h3>4. Cookies</h3><p>Our website uses cookies to improve user experience. You may disable cookies in your browser settings.</p><h3>5. Your Rights</h3><p>You have the right to access, correct, or delete your personal data. Contact us at privacy@mfiling.com for any requests.</p><h3>6. Changes to This Policy</h3><p>We may update this policy periodically. Continued use of our services constitutes acceptance of the updated policy.</p><p><em>Last updated: January 2025</em></p>'),
        ('refund', 'Refund Policy', '<h2>Refund Policy</h2><p>MFiling strives to deliver high-quality services. Our refund policy is designed to be fair and transparent.</p><h3>1. Eligibility for Refund</h3><p>Refunds are applicable if MFiling is unable to complete the service due to reasons within our control, or if you cancel before work has commenced.</p><h3>2. Non-Refundable Items</h3><p>Government fees, stamp duty, and third-party charges once paid are non-refundable. Professional fees are non-refundable once the work has been initiated.</p><h3>3. Refund Process</h3><p>To request a refund, contact support@mfiling.com with your order details. Approved refunds are processed within 7–10 working days to the original payment method.</p><h3>4. Partial Refunds</h3><p>In cases where partial work has been completed, a proportionate refund may be issued at our discretion.</p><h3>5. Money-Back Guarantee</h3><p>If we are unable to deliver your service within the committed timeline due to our fault, you are entitled to a full refund of the professional fee.</p><h3>6. Contact</h3><p>For refund queries, email us at support@mfiling.com or call +91 89520 06555.</p><p><em>Last updated: January 2025</em></p>')`);
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS about_settings (
        \`key\`   VARCHAR(80) NOT NULL PRIMARY KEY,
        \`value\` TEXT
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS team_members (
        id             INT AUTO_INCREMENT PRIMARY KEY,
        name           VARCHAR(150) NOT NULL,
        role           VARCHAR(150),
        specialization VARCHAR(300),
        initials       VARCHAR(10),
        color          VARCHAR(20) DEFAULT '#1a3c8f',
        image          VARCHAR(300),
        sort_order     INT DEFAULT 0,
        is_active      TINYINT(1) DEFAULT 1
      )`);

    // Seed about_settings
    const [[{abCnt}]] = await conn.query('SELECT COUNT(*) AS abCnt FROM about_settings');
    if (abCnt === 0) {
      await conn.query(`INSERT INTO about_settings (\`key\`,\`value\`) VALUES
        ('story_heading',  'Making Business Compliance Accessible to Every Indian'),
        ('story_p1',       'MFiling was founded with a simple mission: to remove the complexity and cost barriers that prevent Indian entrepreneurs from properly registering and running their businesses.'),
        ('story_p2',       'We believe that every business owner — whether in Mumbai, Manipur, or a small town in Rajasthan — deserves access to expert legal and financial guidance at affordable prices.'),
        ('story_p3',       'Today, with a team of 50+ expert Chartered Accountants and Company Secretaries, we have helped over 10,000 businesses start, grow, and stay compliant.'),
        ('stat1_value',    '2017'),  ('stat1_label', 'Founded'),
        ('stat2_value',    '10K+'),  ('stat2_label', 'Clients'),
        ('stat3_value',    '50+'),   ('stat3_label', 'Experts'),
        ('mission_text',   'Simplify compliance for every Indian business'),
        ('vision_text',    'India\\'s #1 online platform for business services'),
        ('values_text',    'Transparency · Expertise · Affordability')`);
    }

    // Seed team members
    const [[{tmCnt}]] = await conn.query('SELECT COUNT(*) AS tmCnt FROM team_members');
    if (tmCnt === 0) {
      await conn.query(`INSERT INTO team_members (name,role,specialization,initials,color,sort_order) VALUES
        ('CA Vikram Singh',   'Co-Founder & CEO',       'Former Big 4 Partner, 18 years in corporate taxation',              'VS','#1a3c8f',1),
        ('CS Deepa Nair',     'Co-Founder & COO',       'Expert in corporate law and MCA compliance, 15 years experience',   'DN','#7c3aed',2),
        ('Adv. Rahul Sharma', 'Head of Legal Services', 'Trademark and IP law specialist, LLM from Delhi University',        'RS','#059669',3)`);
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_prices (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        service_id INT NOT NULL,
        state_name VARCHAR(100) NOT NULL,
        price      DECIMAL(10,2) NOT NULL DEFAULT 0,
        UNIQUE KEY uq_svc_state (service_id, state_name),
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS admin_table (
        id           INT AUTO_INCREMENT PRIMARY KEY,
        username     VARCHAR(80)  NOT NULL UNIQUE,
        email        VARCHAR(150) NOT NULL UNIQUE,
        password     VARCHAR(255) NOT NULL,
        mobile_no    VARCHAR(15),
        created_date DATETIME     DEFAULT CURRENT_TIMESTAMP,
        status       ENUM('active','inactive') DEFAULT 'active'
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS timeline_master (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        title       VARCHAR(200) NOT NULL,
        description TEXT,
        icon        VARCHAR(80)  DEFAULT 'fas fa-check-circle',
        duration    VARCHAR(60),
        sort_order  INT          DEFAULT 0,
        is_active   TINYINT(1)   DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_timeline_master_links (
        id          INT AUTO_INCREMENT PRIMARY KEY,
        service_id  INT NOT NULL,
        timeline_id INT NOT NULL,
        sort_order  INT DEFAULT 0,
        FOREIGN KEY (service_id)  REFERENCES services(id)       ON DELETE CASCADE,
        FOREIGN KEY (timeline_id) REFERENCES timeline_master(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS service_testimonial_links (
        id             INT AUTO_INCREMENT PRIMARY KEY,
        service_id     INT NOT NULL,
        testimonial_id INT NOT NULL,
        sort_order     INT DEFAULT 0,
        FOREIGN KEY (service_id)     REFERENCES services(id)    ON DELETE CASCADE,
        FOREIGN KEY (testimonial_id) REFERENCES testimonials(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS package_prices (
        id           INT AUTO_INCREMENT PRIMARY KEY,
        package_id   INT NOT NULL,
        state_name   VARCHAR(100) NOT NULL,
        price        DECIMAL(10,2) NOT NULL DEFAULT 0,
        UNIQUE KEY uq_pkg_state (package_id, state_name),
        FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS cart (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        session_id VARCHAR(100) NOT NULL,
        service_id INT NOT NULL,
        state_name VARCHAR(100) NOT NULL,
        price      DECIMAL(10,2) NOT NULL,
        quantity   INT DEFAULT 1,
        added_at   TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_cart (session_id, service_id, state_name),
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS clients (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        name          VARCHAR(150) NOT NULL,
        email         VARCHAR(160) NOT NULL UNIQUE,
        phone         VARCHAR(20),
        password      VARCHAR(255) NOT NULL,
        city          VARCHAR(100),
        state         VARCHAR(100),
        address       TEXT,
        pincode       VARCHAR(10),
        gst_number    VARCHAR(20),
        reset_token   VARCHAR(100),
        reset_expires DATETIME,
        is_active     TINYINT(1) DEFAULT 1,
        created_at    TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS order_items (
        id           INT AUTO_INCREMENT PRIMARY KEY,
        order_id     INT NOT NULL,
        service_id   INT,
        service_name VARCHAR(200) NOT NULL,
        state_name   VARCHAR(100),
        price        DECIMAL(10,2) NOT NULL,
        quantity     INT DEFAULT 1,
        FOREIGN KEY (order_id)   REFERENCES orders(id)   ON DELETE CASCADE,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE SET NULL
      )`);

    // ── Invoices table ─────────────────────────────────────
    await conn.query(`
      CREATE TABLE IF NOT EXISTS invoices (
        id              INT AUTO_INCREMENT PRIMARY KEY,
        order_id        INT NOT NULL UNIQUE,
        payment_status  ENUM('paid','unpaid') DEFAULT 'unpaid',
        paid_at         TIMESTAMP NULL,
        created_at      TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (order_id) REFERENCES orders(id) ON DELETE CASCADE
      )`);

    // ── Package ratings table ──────────────────────────────
    await conn.query(`
      CREATE TABLE IF NOT EXISTS package_ratings (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        client_id  INT NOT NULL,
        package_id INT NOT NULL,
        rating     TINYINT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_client_pkg (client_id, package_id),
        FOREIGN KEY (client_id)  REFERENCES clients(id)  ON DELETE CASCADE,
        FOREIGN KEY (package_id) REFERENCES packages(id) ON DELETE CASCADE
      )`);

    // ── Safe migrations (add columns that may be missing in existing DBs) ──
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS category_id INT NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS slug        VARCHAR(150) NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS short_desc  VARCHAR(255) NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS full_desc   TEXT NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS is_featured TINYINT(1) DEFAULT 0`);
    await conn.query(`ALTER TABLE blog_posts ADD COLUMN IF NOT EXISTS image VARCHAR(300) NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS subtitle        VARCHAR(300) NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS highlight_tag   VARCHAR(80)  NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS image           VARCHAR(300) NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS youtube_url     VARCHAR(500) NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS rating          DECIMAL(2,1) DEFAULT 5.0`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS subcategory_id  INT NULL`);
    await conn.query(`ALTER TABLE service_documents ADD COLUMN IF NOT EXISTS doc_type ENUM('required','deliverable') DEFAULT 'required'`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS client_id      INT NULL`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS transaction_id VARCHAR(100) NULL`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS address        TEXT NULL`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS landmark       VARCHAR(200) NULL`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS city           VARCHAR(100) NULL`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS pincode        VARCHAR(10) NULL`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS gst_number     VARCHAR(20) NULL`);
    await conn.query(`ALTER TABLE orders ADD COLUMN IF NOT EXISTS order_type     VARCHAR(20) DEFAULT 'enquiry'`);

    // Services — menu & detail page fields
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS page_title  VARCHAR(300) NULL`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS sort_order  INT DEFAULT 0`);
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS show_in_nav TINYINT(1) DEFAULT 1`);
    await conn.query(`ALTER TABLE categories ADD COLUMN IF NOT EXISTS show_in_nav TINYINT(1) DEFAULT 1`);
    await conn.query(`ALTER TABLE subcategories ADD COLUMN IF NOT EXISTS show_in_nav TINYINT(1) DEFAULT 1`);

    // Cart — package support
    await conn.query(`ALTER TABLE cart MODIFY COLUMN service_id INT NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE cart ADD COLUMN IF NOT EXISTS item_type    ENUM('service','package') DEFAULT 'service'`).catch(()=>{});
    await conn.query(`ALTER TABLE cart ADD COLUMN IF NOT EXISTS package_id   INT NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE cart ADD COLUMN IF NOT EXISTS display_name VARCHAR(200) NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE cart ADD COLUMN IF NOT EXISTS remarks      TEXT NULL`).catch(()=>{});

    // Order items — package support
    await conn.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS item_type  ENUM('service','package') DEFAULT 'service'`).catch(()=>{});
    await conn.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS package_id INT NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS remarks    TEXT NULL`).catch(()=>{});

    // Packages — avg rating
    await conn.query(`ALTER TABLE packages ADD COLUMN IF NOT EXISTS avg_rating DECIMAL(2,1) DEFAULT 0`).catch(()=>{});

    // Multi-currency support
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS price_usd DECIMAL(10,2) DEFAULT NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE services ADD COLUMN IF NOT EXISTS price_eur DECIMAL(10,2) DEFAULT NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE packages ADD COLUMN IF NOT EXISTS price_usd DECIMAL(10,2) DEFAULT NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE packages ADD COLUMN IF NOT EXISTS price_eur DECIMAL(10,2) DEFAULT NULL`).catch(()=>{});
    await conn.query(`ALTER TABLE cart ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'INR'`).catch(()=>{});
    await conn.query(`ALTER TABLE order_items ADD COLUMN IF NOT EXISTS currency VARCHAR(3) NOT NULL DEFAULT 'INR'`).catch(()=>{});

    await conn.query(`
      CREATE TABLE IF NOT EXISTS newsletter_subscribers (
        id            INT AUTO_INCREMENT PRIMARY KEY,
        email         VARCHAR(160) NOT NULL UNIQUE,
        name          VARCHAR(120),
        subscribed_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        is_active     TINYINT(1) DEFAULT 1
      )`);

    await conn.query(`
      CREATE TABLE IF NOT EXISTS ratings (
        id         INT AUTO_INCREMENT PRIMARY KEY,
        client_id  INT NOT NULL,
        service_id INT NOT NULL,
        rating     TINYINT NOT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY uq_client_service (client_id, service_id),
        FOREIGN KEY (client_id)  REFERENCES clients(id)  ON DELETE CASCADE,
        FOREIGN KEY (service_id) REFERENCES services(id) ON DELETE CASCADE
      )`);

    // ── Consult page settings & form fields ──────────────
    await conn.query(`
      CREATE TABLE IF NOT EXISTS consult_page_settings (
        setting_key   VARCHAR(100) NOT NULL PRIMARY KEY,
        setting_value TEXT
      )`);
    const defaultConsultSettings = [
      ['hero_title',       'Book Free Consultation'],
      ['hero_subtitle',    'Speak to our expert CA & CS team. Get answers to your business compliance questions.'],
      ['left_heading',     'Our Experts Are Ready to Help'],
      ['left_subheading',  'All consultations are free, confidential, and conducted by qualified CAs and Company Secretaries.'],
      ['form_title',       'Request Free Consultation'],
      ['form_subtitle',    "Fill in the form below and we'll call you within 2 hours."],
      ['success_message',  'Thank you! Our expert will call you within 2 business hours on the provided number.'],
      ['show_experts_panel','1'],
    ];
    for (const [k, v] of defaultConsultSettings) {
      await conn.query('INSERT IGNORE INTO consult_page_settings (setting_key,setting_value) VALUES (?,?)', [k, v]);
    }

    await conn.query(`
      CREATE TABLE IF NOT EXISTS consult_form_fields (
        field_key   VARCHAR(50)  NOT NULL PRIMARY KEY,
        label       VARCHAR(200) NOT NULL DEFAULT '',
        placeholder VARCHAR(200) NOT NULL DEFAULT '',
        is_enabled  TINYINT(1)  NOT NULL DEFAULT 1,
        is_required TINYINT(1)  NOT NULL DEFAULT 0,
        sort_order  INT         NOT NULL DEFAULT 0
      )`);
    const defaultFields = [
      ['name',      'Full Name',         'Your full name',             1, 1, 1],
      ['email',     'Email Address',     'your@email.com',             1, 1, 2],
      ['phone',     'Phone Number',      '+91 98765 43210',            1, 1, 3],
      ['expert_id', 'Select Expert',     '',                           1, 0, 4],
      ['service_id','Service Required',  '',                           1, 0, 5],
      ['message',   'Brief Description', 'Describe your query...',     1, 0, 6],
    ];
    for (const [key, label, placeholder, enabled, required, sort] of defaultFields) {
      await conn.query(
        'INSERT IGNORE INTO consult_form_fields (field_key,label,placeholder,is_enabled,is_required,sort_order) VALUES (?,?,?,?,?,?)',
        [key, label, placeholder, enabled, required, sort]
      );
    }

    // ── Seed only if tables are empty ────────────────────
    const [[{ cnt }]] = await conn.query('SELECT COUNT(*) AS cnt FROM categories');
    if (cnt === 0) await seedData(conn);

    const [[{wcnt}]] = await conn.query('SELECT COUNT(*) AS wcnt FROM why_choose_us');
    if (wcnt === 0) {
      const wcu = [
        ['fas fa-user-tie','Expert CA & CS Team','10+ years experienced Chartered Accountants and Company Secretaries handle your work.',1],
        ['fas fa-bolt','Fast Processing','Most services completed in 3-7 working days with real-time status updates.',2],
        ['fas fa-indian-rupee-sign','Transparent Pricing','All-inclusive pricing with no hidden charges. Government fees included.',3],
        ['fas fa-shield-halved','100% Secure','Your documents and data are completely safe with us. Confidential and encrypted.',4],
        ['fas fa-headset','Dedicated Support','Dedicated relationship manager assigned for each client. Mon-Sat 9AM-7PM.',5],
        ['fas fa-rotate-left','Money-back Guarantee','If we fail to deliver, we refund 100%. Zero risk for you.',6],
      ];
      for (const [icon,title,description,sort_order] of wcu) {
        await conn.query('INSERT INTO why_choose_us (icon,title,description,sort_order) VALUES (?,?,?,?)',[icon,title,description,sort_order]);
      }
    }

    const [[{scnt}]] = await conn.query('SELECT COUNT(*) AS scnt FROM site_settings');
    if (scnt === 0) {
      const settings = [
        ['site_name','MFiling'],['site_tagline','Business Registration & Compliance Services in India'],
        ['phone','+91 89520 06555'],['email','info@mfiling.com'],
        ['address','123, Business Hub, New Delhi - 110001'],['whatsapp','918952006555'],
        ['working_hours','Mon-Sat: 9 AM - 7 PM'],
        ['facebook_url','https://facebook.com'],['linkedin_url','https://linkedin.com'],['youtube_url','https://youtube.com'],['twitter_url','https://twitter.com'],
        ['working_hours','Mon–Sat: 9 AM – 7 PM'],
        ['hero_title','Register & Grow Your||Business in India'],
        ['hero_subtitle','Expert CA & CS support for Company Registration, GST, Trademark, ITR Filing, and complete Compliance.'],
        ['hero_cta_text','Get Free Consultation'],['hero_cta_link','/contact'],
        ['trust_badge','Trusted by 10,000+ Businesses Across India'],
        ['footer_about',"MFiling is India's leading online business compliance platform."],
      ];
      for (const [k,v] of settings) {
        await conn.query('INSERT INTO site_settings (setting_key,setting_value) VALUES (?,?)',[k,v]);
      }
    }

    const [[{pmCnt}]] = await conn.query('SELECT COUNT(*) AS pmCnt FROM process_master');
    if (pmCnt === 0) {
      await conn.query(`INSERT INTO process_master (step_number,title,description,duration,icon,sort_order) VALUES
        (1,'Submit Your Request','Fill our simple online form and upload scanned documents.','Day 1','fas fa-upload',1),
        (2,'Expert Review','Our CA/CS verifies documents and prepares the application.','Day 1–2','fas fa-user-check',2),
        (3,'Government Filing','We submit the application to the relevant authority online.','Day 2–5','fas fa-landmark',3),
        (4,'Approval & Delivery','Receive the certificate/acknowledgment in your email inbox.','Day 5–15','fas fa-certificate',4)`);
    }

    const [[{bmCnt}]] = await conn.query('SELECT COUNT(*) AS bmCnt FROM benefit_master');
    if (bmCnt === 0) {
      await conn.query(`INSERT INTO benefit_master (icon,title,description,sort_order) VALUES
        ('fas fa-file-contract','Complete end-to-end filing','Handled by expert CAs and CSs from start to finish',1),
        ('fas fa-bell','Real-time status updates','Via email and SMS at every step',2),
        ('fas fa-indian-rupee-sign','Government fee included','No hidden charges — all fees included in quoted price',3),
        ('fas fa-user-tie','Dedicated CA/CS manager','Your own relationship manager for all queries',4),
        ('fas fa-envelope-open-text','Digital document delivery','All certificates delivered digitally to your inbox',5),
        ('fas fa-rotate-left','Money-back guarantee','Full refund if we cannot process your application',6)`);
    }

    const [[{fmCnt}]] = await conn.query('SELECT COUNT(*) AS fmCnt FROM faq_master');
    if (fmCnt === 0) {
      await conn.query(`INSERT INTO faq_master (question,answer,sort_order) VALUES
        ('How long does this process take?','Most services are completed within 7–15 working days, depending on government processing time.',1),
        ('Are government fees included?','Yes, the price shown is all-inclusive — government fees, professional fees, and GST included. No hidden charges.',2),
        ('Do I need to visit your office?','No. The entire process is 100% online. You submit documents digitally and we deliver via email.',3),
        ('What if my application gets rejected?','We re-file at no additional cost. Our experts review everything carefully to minimise rejection chances.',4)`);
    }

    // Safe: insert any new site_settings keys added after initial seed
    for (const [k, v] of [
      ['twitter_url','https://twitter.com'],['working_hours','Mon–Sat: 9 AM – 7 PM'],
      // Why Choose Us section
      ['wcu_badge','Why Choose MFiling'],
      ['wcu_heading','We Make Business Compliance||Easy & Affordable'],
      ['wcu_subtext','Trusted by 10,000+ businesses across India for expert CA & CS services.'],
      ['wcu_btn_text','Learn More About Us'],['wcu_btn_link','/about'],
      // Services section
      ['svc_badge','Our Services'],
      ['svc_heading','Our Most Popular Services'],
      ['svc_subtext','Chosen by thousands of entrepreneurs and businesses across India.'],
      ['svc_btn_text','View All Services'],['svc_btn_link','/services'],
      // How It Works section
      ['hiw_badge','Process'],['hiw_heading','How It Works — 4 Simple Steps'],
      // Testimonials section
      ['testi_badge','Testimonials'],['testi_heading','What Our Clients Say'],
      ['testi_subtext','Join 10,000+ businesses who trust MFiling for their compliance needs.'],
      // Blog section
      ['blog_badge','Blog'],['blog_heading','Latest||Articles & Insights'],
      ['blog_subtext','Expert tips on GST, company registration, compliance, and more.'],
      ['blog_btn_text','View All Articles'],['blog_btn_link','/blog'],
    ]) {
      await conn.query('INSERT IGNORE INTO site_settings (setting_key,setting_value) VALUES (?,?)', [k, v]);
    }

    console.log('✅  Database ready');
  } finally {
    conn.release();
  }
}

async function seedData(conn) {
  // Categories
  const cats = [
    ['Company Registration', 'company-registration', 'fas fa-building',        '#1a3c8f', 'Start your business journey with the right structure.', 1],
    ['Trademark & IP',       'trademark-ip',         'fas fa-trademark',        '#7c3aed', 'Protect your brand and intellectual property.',          2],
    ['GST Services',         'gst-services',         'fas fa-file-invoice',     '#059669', 'Complete GST registration and filing solutions.',         3],
    ['Income Tax',           'income-tax',           'fas fa-calculator',       '#dc2626', 'ITR filing, TDS, and tax planning made easy.',            4],
    ['MCA & ROC',            'mca-roc',              'fas fa-gavel',            '#d97706', 'MCA annual filing and ROC compliance services.',          5],
    ['Compliance',           'compliance',           'fas fa-shield-halved',    '#0891b2', 'Annual and monthly compliance for your business.',        6],
    ['Personal Services',    'personal-services',    'fas fa-user-circle',      '#db2777', 'PAN card, Aadhaar, and personal tax filing.',             7],
    ['International',        'international',        'fas fa-globe',            '#16a34a', 'Setup and compliance for international businesses.',      8],
  ];
  for (const [name, slug, icon, color, description, sort_order] of cats) {
    await conn.query(
      'INSERT INTO categories (name,slug,icon,color,description,sort_order) VALUES (?,?,?,?,?,?)',
      [name, slug, icon, color, description, sort_order]
    );
  }

  // Services
  const [[{ id: cReg }]]  = await conn.query("SELECT id FROM categories WHERE slug='company-registration'");
  const [[{ id: cTm }]]   = await conn.query("SELECT id FROM categories WHERE slug='trademark-ip'");
  const [[{ id: cGst }]]  = await conn.query("SELECT id FROM categories WHERE slug='gst-services'");
  const [[{ id: cItax }]] = await conn.query("SELECT id FROM categories WHERE slug='income-tax'");
  const [[{ id: cMca }]]  = await conn.query("SELECT id FROM categories WHERE slug='mca-roc'");
  const [[{ id: cComp }]] = await conn.query("SELECT id FROM categories WHERE slug='compliance'");
  const [[{ id: cPers }]] = await conn.query("SELECT id FROM categories WHERE slug='personal-services'");
  const [[{ id: cIntl }]] = await conn.query("SELECT id FROM categories WHERE slug='international'");

  const services = [
    [cReg,  'Private Limited Company', 'private-limited',          'Most popular business structure in India with limited liability.',         6999, 'fas fa-building',        1, 1],
    [cReg,  'LLP Registration',        'llp',                      'Limited Liability Partnership — flexible structure for professionals.',    5999, 'fas fa-handshake',       1, 1],
    [cReg,  'One Person Company',      'opc',                      'Perfect for solo entrepreneurs who want limited liability protection.',    4999, 'fas fa-user-tie',        1, 0],
    [cReg,  'Partnership Firm',        'partnership-firm',         'Simple and flexible business structure for two or more partners.',         3999, 'fas fa-users',           1, 0],
    [cReg,  'Sole Proprietorship',     'sole-proprietorship',      'Simplest business structure for individual business owners.',             2999, 'fas fa-person',          1, 0],
    [cTm,   'Trademark Registration',  'trademark-registration',   'Register your brand name, logo, and slogan under the Trade Marks Act.',   4999, 'fas fa-trademark',       1, 1],
    [cTm,   'Trademark Search',        'trademark-search',         'Check availability of your brand name before registration.',              999,  'fas fa-magnifying-glass', 1, 0],
    [cTm,   'Trademark Renewal',       'trademark-renewal',        'Renew your existing trademark registration every 10 years.',             3999, 'fas fa-rotate',          1, 0],
    [cGst,  'GST Registration',        'gst-registration',         'Mandatory registration for businesses with turnover above threshold.',    1499, 'fas fa-file-invoice',    1, 1],
    [cGst,  'GST Return Filing',       'gst-return-filing',        'Monthly, quarterly and annual GST return filing by experts.',            1999, 'fas fa-file-arrow-up',   1, 0],
    [cGst,  'GST LUT Filing',          'gst-lut-filing',           'Letter of Undertaking for zero-rated supplies and exports.',              999,  'fas fa-file-export',     1, 0],
    [cItax, 'Income Tax Return',       'income-tax-return',        'File your ITR accurately with our tax experts.',                          999,  'fas fa-calculator',      1, 1],
    [cItax, 'Tax Planning',            'tax-planning',             'Optimize your tax liability with strategic tax planning.',               2999, 'fas fa-chart-line',      1, 0],
    [cItax, 'TDS Return Filing',       'tds-return-filing',        'Quarterly TDS return filing and TDS certificate generation.',            1499, 'fas fa-receipt',         1, 0],
    [cMca,  'MCA Annual Filing',       'mca-annual-filing',        'Mandatory annual filing with Ministry of Corporate Affairs.',            4999, 'fas fa-gavel',           1, 1],
    [cMca,  'ROC Compliance',          'roc-compliance',           'Complete Registrar of Companies compliance management.',                 5999, 'fas fa-landmark',        1, 0],
    [cMca,  'Company Name Change',     'company-name-change',      'Change your registered company name with all regulatory formalities.',   3999, 'fas fa-pen-to-square',   1, 0],
    [cComp, 'Annual Compliance',       'annual-compliance',        'End-to-end annual compliance package for your company.',                 9999, 'fas fa-shield-halved',   1, 1],
    [cComp, 'Monthly Compliance',      'monthly-compliance',       'Monthly compliance management including GST, TDS, and payroll.',         4999, 'fas fa-calendar-check',  1, 0],
    [cPers, 'PAN Card Application',    'pan-card',                 'Apply for a new PAN card or make corrections to existing PAN.',          299,  'fas fa-id-card',         1, 0],
    [cPers, 'Aadhaar Update',          'aadhaar-update',           'Update your name, address, or biometric data in Aadhaar.',              199,  'fas fa-fingerprint',     1, 0],
    [cIntl, 'International Company',   'international-company',    'Set up your business internationally with expert guidance.',            19999, 'fas fa-globe',           1, 1],
    [cIntl, 'Foreign Registration',    'foreign-company-india',    'Register a foreign company in India under the Companies Act.',          24999, 'fas fa-flag',            1, 0],
  ];
  for (const [cat_id, name, slug, short_desc, price, icon, is_active, is_featured] of services) {
    await conn.query(
      'INSERT INTO services (category_id,name,slug,short_desc,price,icon,is_active,is_featured) VALUES (?,?,?,?,?,?,?,?)',
      [cat_id, name, slug, short_desc, price, icon, is_active, is_featured]
    );
  }

  // Pricing plans
  const plans = [
    ['Basic',    2999, 'year', JSON.stringify(['1 Company Registration','GST Registration','PAN Card Assistance','Email Support','1 Month Free Consultation']),          0, 1],
    ['Standard', 5999, 'year', JSON.stringify(['Everything in Basic','Trademark Search','GST Return Filing (3 months)','Income Tax Return Filing','Priority Support']),  1, 2],
    ['Premium',  9999, 'year', JSON.stringify(['Everything in Standard','Annual Compliance Package','ROC Filing','Dedicated CA/CS Manager','24/7 Phone Support']),      0, 3],
  ];
  for (const [name, price, period, features, is_popular, sort_order] of plans) {
    await conn.query(
      'INSERT INTO pricing_plans (name,price,period,features,is_popular,sort_order) VALUES (?,?,?,?,?,?)',
      [name, price, period, features, is_popular, sort_order]
    );
  }

  // Testimonials
  const testimonials = [
    ['Rajesh Kumar',   'CEO',          'TechNova Pvt Ltd',   'MFiling made our Private Limited registration incredibly smooth. The team guided us through every step. Highly recommend!', 5, 'RK', '#1a3c8f'],
    ['Priya Sharma',   'Founder',      'Green Organic Co.',  'Got our GST registration and trademark done in record time. The CA team is very knowledgeable and responsive.',              5, 'PS', '#7c3aed'],
    ['Amit Verma',     'Director',     'Verma Exports',      'Excellent service for our annual compliance. We have been using MFiling for 2 years and never faced any issues.',           5, 'AV', '#059669'],
    ['Sneha Patel',    'Partner',      'SP Law Associates',  'The LLP registration process was completed within a week. Professional team and transparent pricing. 10/10!',               5, 'SP', '#dc2626'],
    ['Mohammed Raza',  'Proprietor',   'Raza Traders',       'Very affordable and fast. MFiling handled our GST filing for the entire year without any errors. Great value!',             5, 'MR', '#d97706'],
  ];
  for (const [name, role, company, review, rating, initials, color] of testimonials) {
    await conn.query(
      'INSERT INTO testimonials (name,role,company,review,rating,initials,color) VALUES (?,?,?,?,?,?,?)',
      [name, role, company, review, rating, initials, color]
    );
  }

  // Blog posts
  const posts = [
    ['How to Register a Private Limited Company in India (2025 Guide)',
     'register-private-limited-company-india-2025',
     'A step-by-step guide to registering your Private Limited Company in India — covering documents, process, timelines, and costs.',
     'Company Registration', '2025-01-15'],
    ['GST Registration: Who Needs It and How to Apply?',
     'gst-registration-who-needs-it-how-to-apply',
     'Understand GST registration thresholds, eligibility, required documents, and the complete online application process.',
     'GST Services', '2025-02-10'],
    ['Annual Compliance Checklist for Private Limited Companies in 2025',
     'annual-compliance-checklist-private-limited-2025',
     'Stay compliant with your annual filing requirements. Download our complete checklist for Private Limited Companies.',
     'Compliance', '2025-03-05'],
  ];
  for (const [title, slug, excerpt, category_tag, pub_date] of posts) {
    await conn.query(
      'INSERT INTO blog_posts (title,slug,excerpt,category_tag,published_at) VALUES (?,?,?,?,?)',
      [title, slug, excerpt, category_tag, pub_date]
    );
  }

  // Lawyers
  const lawyers = [
    ['CA Ankit Joshi',    'Chartered Accountant', 'GST, Income Tax, Company Law',                10, 'Expert CA with 10+ years in business taxation and compliance.',        'AJ', '#1a3c8f'],
    ['CS Neha Gupta',     'Company Secretary',    'Company Registration, ROC, MCA Filings',      8,  'Specialist in corporate law and statutory compliance for companies.',    'NG', '#7c3aed'],
    ['Adv. Rohan Mehta',  'Legal Advocate',       'Trademark, IP Law, Legal Documentation',      12, 'Experienced advocate handling trademark and intellectual property cases.','RM', '#059669'],
    ['CA Sunita Agarwal', 'Chartered Accountant', 'Tax Planning, ITR Filing, International Tax', 15, 'Senior CA specializing in tax optimization for individuals and SMEs.',    'SA', '#dc2626'],
  ];
  for (const [name, designation, specialization, experience, bio, initials, color] of lawyers) {
    await conn.query(
      'INSERT INTO lawyers (name,designation,specialization,experience,bio,initials,color) VALUES (?,?,?,?,?,?,?)',
      [name, designation, specialization, experience, bio, initials, color]
    );
  }

  console.log('✅  Seed data inserted');
}

module.exports = { pool, initDB };
