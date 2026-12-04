
// ============================================================
// SPLITFINITY — APP SHELL
// One continuous page. Navigation only ever scrolls to a
// section; nothing is hidden, routed or snapped. Also handles
// keyboard state, visibility tracking for the Balance Protocol,
// off-screen animation pausing and shared cinematic effects.
// ============================================================

'use strict';

const Shell = (() => {

  // Navigation names → the chapter that holds them.
  const CHAPTERS = {
    acquire: 'ch-ny',
    divide: 'ch-wakanda',
    balance: 'ch-titan',
    bifrost: 'ch-bifrost'
  };

  const NAMES = Object.keys(CHAPTERS);

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');

  const showListeners = [];

  let current = 'acquire';
  let balanceInView = false;


  const reduceMotion = () => motionQuery.matches;
  const $ = id => document.getElementById(id);


  // Kept for compatibility: the page is a single column at
  // every width now.
  const isWide = () => false;


  // A section is "visible" when it is actually on screen. Only
  // the Balance Protocol needs this: its ignition waits until
  // the engine has scrolled into view.
  function isVisible(name) {
    if (name === 'balance') return balanceInView;
    return current === name;
  }


  function onShow(callback) {
    showListeners.push(callback);
  }


  function notifyShown(name) {
    showListeners.forEach(callback => callback(name));
  }


  // ── Section navigation (seven symbols in the header) ────────
  // Shows where the reader is on the page. It is never used to
  // show whether the bill is balanced.

  const NAV = ['acquisition', 'missionDetails', 'squadPanel', 'itemsPanel', 'taxAllocation', 'balanceProtocol', 'bifrost'];

  let activeNav = '';
  let navRaf = 0;

  const navTarget = key => (key === 'bifrost' ? $(CHAPTERS.bifrost) : $(key));

  function updateNav() {
    navRaf = 0;

    const bar = document.querySelector('.topbar');
    const top = bar ? bar.getBoundingClientRect().bottom : 0;
    const line = top + (window.innerHeight - top) * 0.32;
    const atBottom = window.innerHeight + window.scrollY >= document.documentElement.scrollHeight - 4;

    let next = NAV[0];

    for (const key of NAV) {
      const el = navTarget(key);
      if (el && el.getBoundingClientRect().top <= line) next = key;
    }

    if (atBottom) next = 'bifrost';

    if (next === activeNav) return;
    activeNav = next;

    document.querySelectorAll('.snav[data-go]').forEach(btn => {
      const on = btn.dataset.go === next;
      btn.classList.toggle('is-active', on);
      if (on) btn.setAttribute('aria-current', 'location');
      else btn.removeAttribute('aria-current');
    });
  }

  function scheduleNav() {
    if (!navRaf) navRaf = requestAnimationFrame(updateNav);
  }

  // The tax section only exists when the receipt has tax. Its
  // symbol stays visible but is marked unavailable without it.
  function syncTaxNav() {
    const btn = $('snavTax');
    if (!btn) return;

    const has = !!$('taxAllocation');
    btn.classList.toggle('is-unavailable', !has);
    btn.setAttribute('aria-disabled', String(!has));
    btn.dataset.label = has ? 'Tax Allocation' : 'Tax Allocation · no tax on this receipt';
    btn.setAttribute('aria-label', has ? 'Tax Allocation' : 'Tax Allocation, unavailable: no tax on this receipt');
    activeNav = '';
    scheduleNav();
  }


  // Called by the scene controller as the reader scrolls.
  function setCurrent(name) {
    if (!CHAPTERS[name] || name === current) return;
    current = name;
  }


  // Scroll to a chapter (acquire, divide, balance, bifrost) or
  // to any element id. The page is never locked or snapped; the
  // reader can keep scrolling freely in either direction.
  function goTo(name, origin, options = {}) {
    let target = null;

    if (CHAPTERS[name]) {
      target = $(CHAPTERS[name]);
    } else if (name) {
      target = $(name);
    }

    if (!target) return;

    const behavior = options.instant || reduceMotion() ? 'auto' : 'smooth';

    // The first chapter starts at the very top, with the hero.
    if (name === 'acquire') {
      window.scrollTo({ top: 0, behavior });
    } else {
      target.scrollIntoView({ behavior, block: 'start' });
    }

    if (CHAPTERS[name]) {
      setCurrent(name);

      if (window.history && history.replaceState) {
        history.replaceState(null, '', name === 'acquire' ? window.location.pathname : `#${name}`);
      }
    }

    scheduleNav();

    // Focus moves with the reader for keyboard and screen reader
    // users, without a second jump.
    if (origin && origin.matches && origin.matches('[data-go], .link-btn, .btn')) {
      if (!target.hasAttribute('tabindex')) target.setAttribute('tabindex', '-1');
      target.focus({ preventScroll: true });
    }
  }


  // ── Visibility tracking ─────────────────────────────────────

  function watchBalance() {
    const engine = document.querySelector('.bp-engine');

    if (!engine) return;

    if (!('IntersectionObserver' in window)) {
      balanceInView = true;
      return;
    }

    new IntersectionObserver(entries => {
      entries.forEach(entry => {
        const was = balanceInView;
        balanceInView = entry.isIntersecting && entry.intersectionRatio >= 0.45;

        if (balanceInView && !was) notifyShown('balance');
      });
    }, { threshold: [0, 0.45, 0.8] }).observe(engine);
  }


  // Elements marked data-pause-offscreen stop animating while
  // they are scrolled out of view.
  function watchOffscreen() {
    if (!('IntersectionObserver' in window)) return;

    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        entry.target.classList.toggle('is-offscreen', !entry.isIntersecting);
      });
    }, { rootMargin: '120px 0px' });

    document.querySelectorAll('[data-pause-offscreen]').forEach(el => io.observe(el));
  }


  // ── Keyboard handling ───────────────────────────────────────
  // body.kb-open marks that a text field is being edited, so
  // fixed decoration can step aside for the iOS keyboard.

  const TYPING = 'input:not([type=checkbox]):not([type=radio]):not([type=file]):not([type=date]):not([type=button]), textarea, select';

  document.addEventListener('focusin', event => {
    if (event.target.matches && event.target.matches(TYPING)) {
      document.body.classList.add('kb-open');
    }
  });

  document.addEventListener('focusout', () => {
    setTimeout(() => {
      const active = document.activeElement;

      if (!active || !active.matches || !active.matches(TYPING)) {
        document.body.classList.remove('kb-open');
      }
    }, 80);
  });


  // ── Shared effects ──────────────────────────────────────────

  function restart(el, cls) {
    if (!el) return;
    el.classList.remove(cls);
    void el.offsetWidth;
    el.classList.add(cls);
  }


  // Bifrost beam for exporting and sharing. Purely visual and
  // synchronous, so it never delays the native share sheet.
  function bifrost() {
    if (reduceMotion()) return;
    restart($('bifrostFx'), 'go');
  }


  // Disintegration for a departing participant.
  function snap(el, done) {
    if (!el || reduceMotion()) {
      done();
      return;
    }

    if (el.classList.contains('is-snapping')) return;

    const dust = document.createElement('span');
    dust.className = 'dust';

    for (let i = 0; i < 22; i++) {
      const mote = document.createElement('i');
      const angle = -Math.PI * (0.05 + Math.random() * 0.75);
      const distance = 24 + Math.random() * 60;

      mote.style.setProperty('--dx', `${Math.cos(angle) * distance}px`);
      mote.style.setProperty('--dy', `${Math.sin(angle) * distance}px`);
      mote.style.setProperty('--x', `${30 + Math.random() * 40}%`);
      mote.style.setProperty('--y', `${15 + Math.random() * 55}%`);
      mote.style.setProperty('--t', `${(Math.random() * 0.28).toFixed(2)}s`);
      mote.style.setProperty('--s', (0.6 + Math.random() * 1.2).toFixed(2));

      dust.appendChild(mote);
    }

    el.appendChild(dust);
    el.classList.add('is-snapping');

    setTimeout(done, 760);
  }


  // ── Initialisation ──────────────────────────────────────────

  function init() {
    document.querySelectorAll('[data-go]').forEach(control => {
      control.addEventListener('click', event => {
        event.preventDefault();
        if (control.getAttribute('aria-disabled') === 'true') return;
        goTo(control.dataset.go, control);
      });
    });

    window.addEventListener('scroll', scheduleNav, { passive: true });
    window.addEventListener('resize', scheduleNav);

    const taxWrap = $('taxAllocationWrap');
    if (taxWrap && 'MutationObserver' in window) {
      new MutationObserver(syncTaxNav).observe(taxWrap, { childList: true });
    }

    syncTaxNav();
    watchBalance();
    watchOffscreen();

    // A shared link such as /#balance opens at that chapter.
    // The browser's own restoration handles reloads otherwise.
    const fromHash = window.location.hash.replace('#', '');

    if (CHAPTERS[fromHash] && fromHash !== 'acquire') {
      if ('scrollRestoration' in history) history.scrollRestoration = 'manual';
      requestAnimationFrame(() => goTo(fromHash, null, { instant: true }));
    }
  }


  return {
    init,
    goTo,
    setCurrent,
    isVisible,
    isWide,
    onShow,
    reduceMotion,
    restart,
    bifrost,
    snap,
    get current() {
      return current;
    }
  };

})();


// Inline handlers in the markup call goTo directly.
function goTo(name, origin) {
  Shell.goTo(name, origin);
}
