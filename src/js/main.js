import '../styles/main.css';
import Lenis from 'lenis';
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';
import { createWebGLGallery } from './webgl-gallery.js';

gsap.registerPlugin(ScrollTrigger);

/* --------------------------------------------------------------------------
   1. Editorial Letter-by-Letter Preloader
   -------------------------------------------------------------------------- */
function initPreloader() {
  const preloader = document.getElementById('preloader');
  if (!preloader) return;

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const skipDirect =
    Boolean(window.location.hash) || new URLSearchParams(window.location.search).has('nopre');
  const titleEl = preloader.querySelector('.preloader__title');

  if (prefersReduced || skipDirect) {
    preloader.remove();
    return;
  }

  if (titleEl) {
    const raw = titleEl.textContent || 'Sarmad Nadeem';
    titleEl.textContent = '';
    Array.from(raw).forEach((ch, idx) => {
      const span = document.createElement('span');
      span.className = 'preloader__letter';
      span.style.transitionDelay = `${idx * 28}ms`;
      span.textContent = ch === ' ' ? '\u00A0' : ch;
      titleEl.appendChild(span);
    });
  }

  requestAnimationFrame(() => {
    preloader.classList.add('is-animating');
  });

  const dismiss = () => {
    preloader.classList.add('is-done');
    setTimeout(() => preloader.remove(), 950);
  };
  const timer = setTimeout(dismiss, 1300);
  preloader.addEventListener('click', () => {
    clearTimeout(timer);
    dismiss();
  });
}

/* --------------------------------------------------------------------------
   2. Lenis Smooth Scroll + OGL WebGL Gallery Sync
   -------------------------------------------------------------------------- */
function initSmoothScrollAndWebGL() {
  const webgl = createWebGLGallery();

  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return null;

  const lenis = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
  });

  lenis.on('scroll', (e) => {
    ScrollTrigger.update();
    webgl.setVelocity(e.velocity || 0);
  });

  gsap.ticker.add((time) => {
    lenis.raf(time * 1000);
  });
  gsap.ticker.lagSmoothing(0);

  // Smooth anchor scrolling via Lenis
  document.querySelectorAll('a[href^="#"]').forEach((anchor) => {
    anchor.addEventListener('click', (e) => {
      const id = anchor.getAttribute('href');
      if (!id || id === '#') return;
      const target = document.querySelector(id);
      if (!target) return;
      e.preventDefault();
      lenis.scrollTo(target, { offset: -20 });
    });
  });

  return lenis;
}

/* --------------------------------------------------------------------------
   3. Interactive Before / After Comparison Sliders
   -------------------------------------------------------------------------- */
function bindComparisonSlider(slider) {
  if (!slider || slider.dataset.baBound === 'true') return;
  slider.dataset.baBound = 'true';

  const handle = slider.querySelector('.ba-slider__handle');
  const initial = parseFloat(slider.getAttribute('data-initial') || '50');
  let currentPos = isNaN(initial) ? 50 : initial;
  let dragging = false;

  function setPosition(pct) {
    const clamped = Math.max(2, Math.min(98, pct));
    currentPos = clamped;
    slider.style.setProperty('--pos', `${clamped}%`);
    if (handle) handle.setAttribute('aria-valuenow', String(Math.round(clamped)));
    slider.classList.toggle('hide-left-badge', clamped < 18);
    slider.classList.toggle('hide-right-badge', clamped > 82);
  }

  function updateFromClientX(clientX) {
    const rect = slider.getBoundingClientRect();
    if (!rect.width) return;
    setPosition(((clientX - rect.left) / rect.width) * 100);
  }

  setPosition(currentPos);

  slider.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 && e.pointerType === 'mouse') return;
    dragging = true;
    slider.classList.add('is-dragging');
    try {
      slider.setPointerCapture(e.pointerId);
    } catch {}
    updateFromClientX(e.clientX);
  });

  slider.addEventListener('pointermove', (e) => {
    if (!dragging) return;
    updateFromClientX(e.clientX);
  });

  const stop = (e) => {
    if (!dragging) return;
    dragging = false;
    slider.classList.remove('is-dragging');
    try {
      slider.releasePointerCapture(e.pointerId);
    } catch {}
  };

  slider.addEventListener('pointerup', stop);
  slider.addEventListener('pointercancel', stop);

  if (handle) {
    handle.addEventListener('keydown', (e) => {
      const step = e.shiftKey ? 10 : 3;
      if (e.key === 'ArrowLeft') {
        e.preventDefault();
        setPosition(currentPos - step);
      } else if (e.key === 'ArrowRight') {
        e.preventDefault();
        setPosition(currentPos + step);
      } else if (e.key === 'Home') {
        e.preventDefault();
        setPosition(2);
      } else if (e.key === 'End') {
        e.preventDefault();
        setPosition(98);
      }
    });
  }

  slider._setPosition = setPosition;
}

function initAllSliders() {
  document.querySelectorAll('[data-ba-slider]').forEach(bindComparisonSlider);
}

/* --------------------------------------------------------------------------
   4. Fullscreen Dark RAW / Edited Lightbox (tarasyareha.com overlay)
   -------------------------------------------------------------------------- */
function initLightbox(lenis) {
  const lightbox = document.getElementById('lightbox');
  const figures = Array.from(document.querySelectorAll('[data-webgl-figure]'));
  if (!lightbox || !figures.length) return;

  const stage = lightbox.querySelector('.lightbox__stage');
  const slider = lightbox.querySelector('[data-ba-slider]');
  const beforeImg = lightbox.querySelector('.ba-slider__before');
  const afterImg = lightbox.querySelector('.ba-slider__after');
  const titleEl = lightbox.querySelector('[data-lb-title]');
  const noteEl = lightbox.querySelector('[data-lb-note]');
  const counterEl = lightbox.querySelector('[data-lb-counter]');
  const closeBtn = lightbox.querySelector('[data-lb-close]');
  const prevBtn = lightbox.querySelector('[data-lb-prev]');
  const nextBtn = lightbox.querySelector('[data-lb-next]');

  let activeIndex = 0;

  function renderSlide(index) {
    activeIndex = (index + figures.length) % figures.length;
    const fig = figures[activeIndex];
    const beforeSrc = fig.getAttribute('data-before');
    const afterSrc = fig.getAttribute('data-after');
    const title = fig.getAttribute('data-title') || '';
    const note = fig.getAttribute('data-note') || '';
    const orientation = fig.getAttribute('data-orientation') || 'portrait';

    if (beforeImg) beforeImg.src = beforeSrc;
    if (afterImg) afterImg.src = afterSrc;
    if (titleEl) titleEl.textContent = title;
    if (noteEl) noteEl.textContent = note;
    if (counterEl) counterEl.textContent = `${activeIndex + 1} / ${figures.length}`;

    if (slider) {
      slider.classList.toggle('ba-slider--portrait', orientation === 'portrait');
      if (slider._setPosition) slider._setPosition(50);
    }
    if (stage) {
      stage.classList.toggle('lightbox__stage--landscape', orientation === 'landscape');
    }
  }

  function open(index) {
    renderSlide(index);
    lightbox.classList.add('is-open');
    lightbox.setAttribute('aria-hidden', 'false');
    if (lenis) lenis.stop();
    document.body.style.overflow = 'hidden';
  }

  function close() {
    lightbox.classList.remove('is-open');
    lightbox.setAttribute('aria-hidden', 'true');
    if (lenis) lenis.start();
    document.body.style.overflow = '';
  }

  figures.forEach((fig, idx) => {
    fig.addEventListener('click', () => open(idx));
    fig.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' || e.key === ' ') {
        e.preventDefault();
        open(idx);
      }
    });
  });

  if (closeBtn) closeBtn.addEventListener('click', close);
  if (prevBtn) prevBtn.addEventListener('click', () => renderSlide(activeIndex - 1));
  if (nextBtn) nextBtn.addEventListener('click', () => renderSlide(activeIndex + 1));

  lightbox.addEventListener('click', (e) => {
    if (e.target === lightbox) close();
  });

  document.addEventListener('keydown', (e) => {
    if (!lightbox.classList.contains('is-open')) return;
    if (e.key === 'Escape') close();
    if (e.key === 'ArrowLeft' && !e.target.closest('.ba-slider__handle')) {
      renderSlide(activeIndex - 1);
    }
    if (e.key === 'ArrowRight' && !e.target.closest('.ba-slider__handle')) {
      renderSlide(activeIndex + 1);
    }
  });
}

/* --------------------------------------------------------------------------
   5. Portfolio Category Filters
   -------------------------------------------------------------------------- */
function initPortfolioFilter() {
  const buttons = document.querySelectorAll('[data-filter]');
  const items = document.querySelectorAll('[data-category]');
  if (!buttons.length || !items.length) return;

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const filter = btn.getAttribute('data-filter');
      buttons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      items.forEach((item) => {
        const cat = item.getAttribute('data-category');
        if (filter === 'all' || cat === filter) {
          item.removeAttribute('hidden');
        } else {
          item.setAttribute('hidden', '');
        }
      });

      ScrollTrigger.refresh();
    });
  });
}

/* --------------------------------------------------------------------------
   6. USD / GBP / CAD Currency Switcher
   -------------------------------------------------------------------------- */
function initCurrencySwitcher() {
  const buttons = document.querySelectorAll('[data-currency]');
  const priceNodes = document.querySelectorAll('[data-usd]');
  if (!buttons.length || !priceNodes.length) return;

  const rates = {
    USD: { symbol: '$', mult: 1 },
    GBP: { symbol: '£', mult: 0.79 },
    CAD: { symbol: 'CA$', mult: 1.38 },
  };

  buttons.forEach((btn) => {
    btn.addEventListener('click', () => {
      const cur = btn.getAttribute('data-currency');
      const cfg = rates[cur] || rates.USD;

      buttons.forEach((b) => {
        const active = b === btn;
        b.classList.toggle('is-active', active);
        b.setAttribute('aria-pressed', active ? 'true' : 'false');
      });

      priceNodes.forEach((node) => {
        const base = parseFloat(node.getAttribute('data-usd'));
        if (isNaN(base)) return;
        const isWhole = node.getAttribute('data-whole') === 'true';
        const val = base * cfg.mult;
        node.textContent = isWhole ? `${cfg.symbol}${Math.round(val)}` : `${cfg.symbol}${val.toFixed(2)}`;
      });
    });
  });
}

/* --------------------------------------------------------------------------
   7. Single-Open FAQ Accordion
   -------------------------------------------------------------------------- */
function initFaq() {
  const items = document.querySelectorAll('.faq-item');
  items.forEach((item) => {
    const trigger = item.querySelector('.faq-trigger');
    if (!trigger) return;
    trigger.addEventListener('click', () => {
      const isOpen = item.classList.contains('is-open');
      items.forEach((other) => {
        other.classList.remove('is-open');
        const btn = other.querySelector('.faq-trigger');
        if (btn) btn.setAttribute('aria-expanded', 'false');
      });
      if (!isOpen) {
        item.classList.add('is-open');
        trigger.setAttribute('aria-expanded', 'true');
      }
    });
  });
}

/* --------------------------------------------------------------------------
   8. Mobile Drawer
   -------------------------------------------------------------------------- */
function initMobileDrawer(lenis) {
  const toggle = document.querySelector('[data-nav-toggle]');
  const drawer = document.querySelector('[data-mobile-drawer]');
  if (!toggle || !drawer) return;

  function setOpen(open) {
    drawer.classList.toggle('is-open', open);
    drawer.setAttribute('aria-hidden', open ? 'false' : 'true');
    toggle.setAttribute('aria-expanded', open ? 'true' : 'false');
    toggle.textContent = open ? 'Close' : 'Menu';
    if (lenis) open ? lenis.stop() : lenis.start();
    document.body.style.overflow = open ? 'hidden' : '';
  }

  toggle.addEventListener('click', () => setOpen(!drawer.classList.contains('is-open')));
  drawer.querySelectorAll('a').forEach((link) => link.addEventListener('click', () => setOpen(false)));
  document.addEventListener('keydown', (e) => {
    if (e.key === 'Escape' && drawer.classList.contains('is-open')) setOpen(false);
  });
}

/* --------------------------------------------------------------------------
   9. Subtle Editorial Scroll Reveals
   -------------------------------------------------------------------------- */
function initScrollReveals() {
  const prefersReduced =
    window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if (prefersReduced) return;

  document.querySelectorAll('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      y: 28,
      opacity: 0,
      duration: 0.85,
      ease: 'power3.out',
      scrollTrigger: {
        trigger: el,
        start: 'top 86%',
        once: true,
      },
    });
  });
}

/* --------------------------------------------------------------------------
   10. Free Test Edit Form Submission (Vercel /api/test-edit)
   -------------------------------------------------------------------------- */
function initTestEditForm() {
  const form = document.getElementById('sn-test-edit-form');
  if (!form) return;

  const statusEl = document.getElementById('sn-form-status');
  const submitBtn = form.querySelector('button[type="submit"]');
  const defaultText = submitBtn ? submitBtn.textContent : 'Request My Free Test Edit';

  function showStatus(type, msg) {
    if (!statusEl) return;
    statusEl.className = `form-status is-${type}`;
    statusEl.textContent = msg;
  }

  form.addEventListener('submit', async (e) => {
    e.preventDefault();

    const fd = new FormData(form);
    const payload = {
      studio_name: String(fd.get('studio_name') || '').trim(),
      studio_email: String(fd.get('studio_email') || '').trim(),
      studio_region: String(fd.get('studio_region') || ''),
      studio_software: String(fd.get('studio_software') || ''),
      services: fd.getAll('services[]'),
      sample_link: String(fd.get('sample_link') || '').trim(),
      style_notes: String(fd.get('style_notes') || '').trim(),
      website_url_hp: String(fd.get('website_url_hp') || ''),
    };

    if (!payload.studio_name || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(payload.studio_email)) {
      showStatus('error', 'Please enter your studio name and a valid work email address.');
      return;
    }

    if (submitBtn) {
      submitBtn.disabled = true;
      submitBtn.textContent = 'Sending request...';
    }

    try {
      const res = await fetch('/api/test-edit', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });

      const data = await res.json().catch(() => ({}));
      if (res.ok && data.ok) {
        showStatus(
          'success',
          data.message ||
            'Request received! I’ll review your details and reply within 12 hours to begin your complimentary 15-photo test edit.'
        );
        form.reset();
      } else {
        showStatus(
          'error',
          data.message || 'Could not send right now. Please email hello@sarmadnadeem.com directly.'
        );
      }
    } catch {
      showStatus(
        'error',
        'Network error while sending. Please email hello@sarmadnadeem.com directly.'
      );
    } finally {
      if (submitBtn) {
        submitBtn.disabled = false;
        submitBtn.textContent = defaultText;
      }
    }
  });
}

document.addEventListener('DOMContentLoaded', () => {
  initPreloader();
  const lenis = initSmoothScrollAndWebGL();
  initAllSliders();
  initLightbox(lenis);
  initPortfolioFilter();
  initCurrencySwitcher();
  initFaq();
  initMobileDrawer(lenis);
  initScrollReveals();
  initTestEditForm();
});
