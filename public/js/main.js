/* CA Office Automation – Main JS */

// ── Currency Manager ───────────────────────────────────────────
window.CurrencyManager = (function () {
  const KEY     = 'ca_currency';
  const SYMBOLS = { INR: '₹', USD: '$', EUR: '€' };
  const NAMES   = { INR: 'INR', USD: 'USD', EUR: 'EUR' };

  function get() {
  
    return localStorage.getItem(KEY) || 'INR';
   
  }
  
  

  function set(code) {
    if (!SYMBOLS[code]) return;
    localStorage.setItem(KEY, code);
    document.dispatchEvent(new CustomEvent('currencychange', { detail: { currency: code } }));
    applyAll();
    updateDropdowns(code);
  }

  function symbol(code) {
    return SYMBOLS[code || get()] || '₹';
  }

  // format a price — pass the three currency values; picks the right one
  function format(priceINR, priceUSD, priceEUR) {
    const cur = get();
    let val;
    if (cur === 'USD' && priceUSD != null && priceUSD !== '') val = Number(priceUSD);
    else if (cur === 'EUR' && priceEUR != null && priceEUR !== '') val = Number(priceEUR);
    else val = Number(priceINR);
    if (isNaN(val)) val = 0;
    const sym = SYMBOLS[cur];
    if (cur === 'INR') return sym + val.toLocaleString('en-IN', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
    return sym + val.toLocaleString('en-US', { minimumFractionDigits: 0, maximumFractionDigits: 2 });
  }

  // Apply to all elements with data-price-inr attribute
  function applyAll() {
    document.querySelectorAll('[data-price-inr]').forEach(el => {
      const inr = el.dataset.priceInr;
      const usd = el.dataset.priceUsd;
      const eur = el.dataset.priceEur;
      el.textContent = format(inr, usd, eur);
    });
    // Toggle GST note visibility (only applicable for INR)
    document.querySelectorAll('.gst-note').forEach(el => {
      el.style.display = get() === 'INR' ? '' : 'none';
    });
  }

  function updateDropdowns(code) {
    document.querySelectorAll('.currency-select').forEach(el => { el.value = code; });
  }

  // Init on DOM ready
  document.addEventListener('DOMContentLoaded', () => {
    applyAll();
    updateDropdowns(get());
  });

  return { get, set, symbol, format, applyAll };
})();

document.addEventListener('DOMContentLoaded', () => {

  // ── AOS ────────────────────────────────────────────────
  if (typeof AOS !== 'undefined') {
    AOS.init({ once: true, duration: 650, easing: 'ease-out-cubic', offset: 60 });
  }

  // ── Mobile nav ─────────────────────────────────────────
  const hamburger  = document.getElementById('hamburger');
  const mobileNav  = document.getElementById('mobile-nav');
  if (hamburger && mobileNav) {
    hamburger.addEventListener('click', () => {
      hamburger.classList.toggle('open');
      mobileNav.classList.toggle('open');
    });
    mobileNav.querySelectorAll('a').forEach(a =>
      a.addEventListener('click', () => {
        hamburger.classList.remove('open');
        mobileNav.classList.remove('open');
      })
    );
  }

  // ── Scroll-top button ───────────────────────────────────
  const scrollBtn = document.getElementById('scroll-top');
  if (scrollBtn) {
    window.addEventListener('scroll', () => {
      scrollBtn.classList.toggle('visible', window.scrollY > 400);
    });
    scrollBtn.addEventListener('click', () => window.scrollTo({ top: 0, behavior: 'smooth' }));
  }

  // ── Counter animation ───────────────────────────────────
  const counters = document.querySelectorAll('[data-count]');
  if (counters.length) {
    const observer = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting) {
          animateCounter(entry.target);
          observer.unobserve(entry.target);
        }
      });
    }, { threshold: 0.5 });
    counters.forEach(c => observer.observe(c));
  }

  function animateCounter(el) {
    const target   = parseInt(el.dataset.count);
    const suffix   = el.dataset.suffix || '';
    const duration = 1800;
    const step     = target / (duration / 16);
    let current = 0;
    const timer = setInterval(() => {
      current += step;
      if (current >= target) { current = target; clearInterval(timer); }
      el.textContent = Math.floor(current).toLocaleString('en-IN') + suffix;
    }, 16);
  }

  // ── FAQ accordion ───────────────────────────────────────
  document.querySelectorAll('.faq-q').forEach(q => {
    q.addEventListener('click', () => {
      const answer  = q.nextElementSibling;
      const icon    = q.querySelector('.faq-icon');
      const isOpen  = answer.classList.contains('open');
      document.querySelectorAll('.faq-a.open').forEach(a => {
        a.classList.remove('open');
        const i = a.previousElementSibling.querySelector('.faq-icon');
        if (i) i.style.transform = 'rotate(0deg)';
      });
      if (!isOpen) {
        answer.classList.add('open');
        if (icon) icon.style.transform = 'rotate(180deg)';
      }
    });
  });

  // ── Contact form AJAX (fallback if not using server render)
  const contactForm = document.getElementById('ajax-contact');
  if (contactForm) {
    contactForm.addEventListener('submit', async e => {
      e.preventDefault();
      const btn     = contactForm.querySelector('[type=submit]');
      const origTxt = btn.textContent;
      btn.textContent = 'Sending…';
      btn.disabled    = true;
      try {
        const res  = await fetch('/api/orders', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(Object.fromEntries(new FormData(contactForm))) });
        const json = await res.json();
        const alert = document.getElementById('form-result');
        if (json.success) {
          alert.className = 'alert-success';
          alert.innerHTML = '<i class="fas fa-check-circle"></i> Thank you! We\'ll contact you within 24 hours.';
          contactForm.reset();
        } else { throw new Error(json.message); }
      } catch (err) {
        const alert = document.getElementById('form-result');
        alert.className = 'alert-error';
        alert.textContent = 'Something went wrong. Please try again or call us directly.';
      } finally {
        btn.textContent = origTxt;
        btn.disabled    = false;
      }
    });
  }

  // ── Smooth scroll for anchor links ─────────────────────
  document.querySelectorAll('a[href^="#"]').forEach(a => {
    a.addEventListener('click', e => {
      const target = document.querySelector(a.getAttribute('href'));
      if (target) { e.preventDefault(); target.scrollIntoView({ behavior: 'smooth', block: 'start' }); }
    });
  });

});
//New curency function added headers
