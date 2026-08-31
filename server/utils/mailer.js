const nodemailer = require('nodemailer');
const { pool }   = require('../db/connection');

async function getSmtpConfig() {
  const [rows] = await pool.query(
    "SELECT setting_key, setting_value FROM site_settings WHERE setting_key IN ('smtp_host','smtp_port','smtp_user','smtp_pass','smtp_secure')"
  );
  const cfg = {};
  rows.forEach(r => { cfg[r.setting_key] = r.setting_value; });
  return cfg;
}

async function sendOTP(to, otp, name) {
  const cfg = await getSmtpConfig();
  if (!cfg.smtp_user || !cfg.smtp_pass) {
    console.log(`\n📧 [DEV — SMTP not configured] OTP for ${to}: ${otp}\n`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host:   cfg.smtp_host || 'smtp.gmail.com',
    port:   parseInt(cfg.smtp_port) || 587,
    secure: cfg.smtp_secure === '1',
    auth:   { user: cfg.smtp_user, pass: cfg.smtp_pass },
  });
  const from = `"MFiling" <${cfg.smtp_user}>`;
  await transporter.sendMail({
    from,
    to,
    subject: 'Your MFiling Consultation OTP',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:10px">
        <div style="text-align:center;margin-bottom:20px">
          <h2 style="color:#1a3c8f;margin:0">MFiling</h2>
          <p style="color:#64748b;font-size:13px;margin:4px 0">Business Registration & Compliance</p>
        </div>
        <p style="color:#334155;font-size:15px">Hi <strong>${name}</strong>,</p>
        <p style="color:#475569;font-size:14px">
          Your one-time password (OTP) for booking a free consultation is:
        </p>
        <div style="text-align:center;margin:24px 0">
          <span style="display:inline-block;background:#eff6ff;border:2px dashed #1a3c8f;border-radius:10px;padding:14px 32px;font-size:2rem;font-weight:800;letter-spacing:10px;color:#1a3c8f">${otp}</span>
        </div>
        <p style="color:#64748b;font-size:13px">This OTP is valid for <strong>10 minutes</strong>. Do not share it with anyone.</p>
        <hr style="border:none;border-top:1px solid #e2e8f0;margin:20px 0"/>
        <p style="color:#94a3b8;font-size:12px;text-align:center">
          MFiling &bull; +91 89520 06555 &bull; info@mfiling.com
        </p>
      </div>`,
  });
}

async function sendNewsletterWelcome(to) {
  const cfg = await getSmtpConfig();
  if (!cfg.smtp_user || !cfg.smtp_pass) {
    console.log(`\n📧 [DEV] Newsletter welcome → ${to}\n`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: cfg.smtp_host || 'smtp.gmail.com',
    port: parseInt(cfg.smtp_port) || 587,
    secure: cfg.smtp_secure === '1',
    auth: { user: cfg.smtp_user, pass: cfg.smtp_pass },
  });
  await transporter.sendMail({
    from: `"MFiling" <${cfg.smtp_user}>`,
    to,
    subject: 'Welcome to MFiling Newsletter!',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:520px;margin:0 auto;border:1px solid #e2e8f0;border-radius:10px;overflow:hidden">
        <div style="background:#1a3c8f;padding:28px 32px;text-align:center">
          <h2 style="color:#fff;margin:0;font-size:22px">MFiling</h2>
          <p style="color:rgba(255,255,255,.75);margin:4px 0 0;font-size:13px">Business Registration & Compliance</p>
        </div>
        <div style="padding:32px">
          <h3 style="color:#1a3c8f;margin-top:0">You're subscribed!</h3>
          <p style="color:#475569;font-size:14px;line-height:1.7">
            Thank you for subscribing to the MFiling newsletter. You'll now receive the latest updates on:
          </p>
          <ul style="color:#475569;font-size:14px;line-height:2;padding-left:20px">
            <li>GST updates & compliance deadlines</li>
            <li>Business registration tips</li>
            <li>Tax planning alerts</li>
            <li>MCA & ROC filing reminders</li>
          </ul>
          <p style="color:#475569;font-size:14px">Stay compliant and grow your business with expert guidance.</p>
          <a href="https://mfiling.com/services" style="display:inline-block;margin-top:8px;background:#1a3c8f;color:#fff;padding:11px 28px;border-radius:8px;text-decoration:none;font-size:14px;font-weight:600">Explore Our Services</a>
        </div>
        <div style="background:#f8fafc;padding:16px 32px;border-top:1px solid #e2e8f0;text-align:center">
          <p style="color:#94a3b8;font-size:12px;margin:0">MFiling &bull; +91 89520 06555 &bull; info@mfiling.com</p>
        </div>
      </div>`,
  });
}

async function sendNewsletterAdminNotify(subscriberEmail) {
  const cfg = await getSmtpConfig();
  if (!cfg.smtp_user || !cfg.smtp_pass) {
    console.log(`\n📧 [DEV] Admin notify — new subscriber: ${subscriberEmail}\n`);
    return;
  }
  const transporter = nodemailer.createTransport({
    host: cfg.smtp_host || 'smtp.gmail.com',
    port: parseInt(cfg.smtp_port) || 587,
    secure: cfg.smtp_secure === '1',
    auth: { user: cfg.smtp_user, pass: cfg.smtp_pass },
  });
  const [rows] = await pool.query("SELECT setting_value FROM site_settings WHERE setting_key='email' LIMIT 1");
  const adminEmail = rows[0]?.setting_value || cfg.smtp_user;
  await transporter.sendMail({
    from: `"MFiling" <${cfg.smtp_user}>`,
    to: adminEmail,
    subject: 'New Newsletter Subscriber',
    html: `
      <div style="font-family:Arial,sans-serif;max-width:480px;margin:0 auto;padding:24px;border:1px solid #e2e8f0;border-radius:10px">
        <h3 style="color:#1a3c8f;margin-top:0">New Newsletter Subscriber</h3>
        <p style="color:#475569;font-size:14px">A new user has subscribed to the MFiling newsletter:</p>
        <div style="background:#eff6ff;border-radius:8px;padding:14px 18px;margin:16px 0;font-size:15px;font-weight:600;color:#1a3c8f">${subscriberEmail}</div>
        <p style="color:#94a3b8;font-size:12px;margin:0">View all subscribers in the <a href="#" style="color:#1a3c8f">Admin Panel → Subscribers</a>.</p>
      </div>`,
  });
}

module.exports = { sendOTP, sendNewsletterWelcome, sendNewsletterAdminNotify };
