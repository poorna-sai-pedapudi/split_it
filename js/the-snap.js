// ============================================================
// SPLITFINITY — THE SNAP
// Clears the current expense after two explicit confirmations,
// with an ash disintegration of the expense on screen.
//
//   • Nothing is cleared until "Let It All Turn to Dust" or
//     "Complete The Snap". Every other path leaves the bill as
//     it is. The state reset itself is resetExpense() (app.js).
//   • Sharing first reuses shareExpensePDF() (export.js) inside
//     the same tap, as the iOS share sheet requires, and never
//     assumes a closed share sheet means the report was sent.
//   • The dust (see Dust below) reads only the geometry and
//     colours of the visible expense panels: no screenshots, no
//     text or input values, nothing leaves the device.
//   • A timer, and leaving the app mid-animation, both complete
//     a confirmed reset, so it can never be left half done.
// ============================================================

'use strict';

const TheSnap = (() => {

  const $ = id => document.getElementById(id);
  const reduceMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  let running = false;   // confirmed: animation and reset under way
  let modal = null;      // the open confirmation, if any
  let busy = false;      // the share sheet is open
  let lastFocus = null;
  let inerted = [];


  // ── The button ──────────────────────────────────────────────

  function sync() {
    const btn = $('snapBtn');
    if (!btn) return;
    btn.disabled = running || !hasExpenseData();
  }


  // ── Confirmation dialog ─────────────────────────────────────

  const WARN_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true" focusable="false"><path d="M12 3.2 22 20.5H2z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M12 9.5v5.2" stroke="currentColor" stroke-width="1.8" stroke-linecap="round"/><circle cx="12" cy="17.6" r="1.1" fill="currentColor"/></svg>';

  function setInert(on) {
    if (on) {
      inerted = [...document.body.children].filter(el =>
        el !== modal && !el.hasAttribute('inert') && el.tagName !== 'SCRIPT');
      inerted.forEach(el => el.setAttribute('inert', ''));
    } else {
      inerted.forEach(el => el.removeAttribute('inert'));
      inerted = [];
    }
  }

  function open() {
    if (running || modal) return;

    if (scanning) {
      toast('A receipt is being scanned. Wait for it to finish, then use The Snap.', 'err');
      return;
    }

    if (!hasExpenseData()) return;

    lastFocus = document.activeElement;

    modal = document.createElement('div');
    modal.className = 'snap-modal';
    modal.innerHTML = `
      <div class="snap-backdrop"></div>
      <div class="snap-dialog" role="dialog" aria-modal="true" aria-labelledby="snapTitle" aria-describedby="snapDesc">
        <div class="snap-body"></div>
      </div>
    `;
    document.body.appendChild(modal);

    // A tap outside the dialog does nothing: closing is always
    // an explicit choice, and closing never clears anything.
    modal.addEventListener('click', onClick);
    modal.addEventListener('keydown', onKey);

    setInert(true);
    document.documentElement.classList.add('snap-lock');

    stepOne();

    requestAnimationFrame(() => modal && modal.classList.add('is-open'));
  }

  function close({ restoreFocus = true } = {}) {
    if (!modal) return;

    const old = modal;
    modal = null;
    busy = false;

    setInert(false);
    document.documentElement.classList.remove('snap-lock');

    old.classList.remove('is-open');
    setTimeout(() => old.remove(), reduceMotion() ? 0 : 220);

    if (restoreFocus && lastFocus && document.contains(lastFocus)) {
      lastFocus.focus({ preventScroll: true });
    }
  }

  function render({ kicker, title, desc, warning = '', note = '', noteKind = '', actions, focus }) {
    const body = modal.querySelector('.snap-body');

    body.innerHTML = `
      <span class="snap-kicker">${kicker}</span>
      <span class="snap-sigil" aria-hidden="true">${WARN_ICON}</span>
      <h2 class="snap-title" id="snapTitle">${title}</h2>
      <p class="snap-desc" id="snapDesc">${desc}</p>
      ${warning ? `<p class="snap-warning">${WARN_ICON}<span>${warning}</span></p>` : ''}
      ${note ? `<p class="snap-note${noteKind ? ` snap-note--${noteKind}` : ''}" role="status">${note}</p>` : ''}
      <div class="snap-actions">
        ${actions.map(([act, label, kind, disabled]) => `
          <button type="button" class="snap-act snap-act--${kind}" data-act="${act}"${disabled ? ' disabled' : ''}>${label}</button>
        `).join('')}
      </div>
    `;

    const target = body.querySelector(`[data-act="${focus}"]`) || body.querySelector('.snap-act:not([disabled])');
    if (target) target.focus({ preventScroll: true });
  }

  function stepOne() {
    render({
      kicker: 'The Snap · 01 / 02',
      title: 'Are you willing to sacrifice everything?',
      desc: 'Your current receipt, products, allocations and expense summary will turn to dust.',
      warning: 'This action cannot be undone.',
      actions: [
        ['proceed', 'Proceed with The Snap', 'primary'],
        ['close', 'Not yet', 'ghost']
      ],
      // The safe choice holds focus: Enter never moves forward
      // by accident.
      focus: 'close'
    });
  }

  // Can the existing export produce a report right now? The same
  // checks as the Export and Share buttons, nothing bypassed.
  function shareState() {
    if (!items.length) return { ok: false, reasons: ['Add items to the bill'] };
    const blockers = getExportBlockers(calculateBill(items, people));
    return { ok: blockers.length === 0, reasons: blockers.map(b => b[0]) };
  }

  function stepTwo(note = '', noteKind = '') {
    const state = shareState();

    if (!state.ok) {
      note = `The Balance Protocol is incomplete. A report cannot be shared yet.<small>${esc(state.reasons.join(' · '))}</small>`;
      noteKind = 'blocked';
    }

    render({
      kicker: 'The Snap · 02 / 02',
      title: 'One last mission, Avenger.',
      desc: 'Would you like to share the final report with your squad before everything fades away?',
      note,
      noteKind,
      actions: [
        ['share', 'Share with the Squad', 'primary', !state.ok],
        ['dust', 'Let It All Turn to Dust', 'dust'],
        ['close', 'Cancel The Snap', 'ghost']
      ],
      focus: state.ok ? 'share' : 'close'
    });
  }

  function afterShare(outcome) {
    const downloaded = outcome === 'downloaded';

    render({
      kicker: 'The Snap · 02 / 02',
      title: downloaded ? 'The report is saved.' : 'The share sheet has closed.',
      desc: downloaded
        ? 'The PDF was saved to this device. Attach it in WhatsApp, then complete The Snap when you are ready.'
        : 'If the report reached your squad, complete The Snap. Otherwise keep the current expense and share again.',
      actions: [
        ['dust', 'Complete The Snap', 'dust'],
        ['close', 'Keep Current Expense', 'ghost']
      ],
      focus: 'close'
    });
  }

  function share() {
    if (busy) return;
    busy = true;
    modal.querySelectorAll('.snap-act').forEach(b => { b.disabled = true; });

    // Called within this tap: the PDF is built synchronously and
    // the share sheet opens before anything is awaited.
    Promise.resolve(shareExpensePDF()).then(outcome => {
      busy = false;
      if (!modal) return;

      if (outcome === 'shared' || outcome === 'downloaded') {
        afterShare(outcome);
      } else if (outcome === 'cancelled') {
        stepTwo('Sharing was cancelled. Nothing has been cleared.', 'info');
      } else {
        stepTwo('The report could not be shared. Nothing has been cleared.', 'error');
      }
    }, () => {
      busy = false;
      if (modal) stepTwo('The report could not be shared. Nothing has been cleared.', 'error');
    });
  }

  function onClick(e) {
    const btn = e.target.closest('.snap-act');
    if (!btn || btn.disabled || busy) return;

    switch (btn.dataset.act) {
      case 'proceed': stepTwo(); break;
      case 'share': share(); break;
      case 'dust': confirmed(); break;
      case 'close': close(); break;
    }
  }

  function onKey(e) {
    if (e.key === 'Escape') {
      e.preventDefault();
      if (!busy) close();
      return;
    }

    // Keep keyboard focus inside the dialog.
    if (e.key === 'Tab') {
      const list = [...modal.querySelectorAll('.snap-act:not([disabled])')];
      if (!list.length) return;
      const first = list[0];
      const last = list[list.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      } else if (!modal.contains(document.activeElement)) {
        e.preventDefault();
        first.focus();
      }
    }
  }


  // ── The confirmed snap ──────────────────────────────────────

  let veil = null;

  function lock() {
    setInert(true);
    veil = document.createElement('div');
    veil.className = 'snap-veil';
    veil.addEventListener('touchmove', e => e.preventDefault(), { passive: false });
    veil.addEventListener('wheel', e => e.preventDefault(), { passive: false });
    document.body.appendChild(veil);
    document.documentElement.classList.add('snap-lock');
  }

  function unlock() {
    setInert(false);
    document.documentElement.classList.remove('snap-lock');
    if (veil) veil.remove();
    veil = null;
  }

  function confirmed() {
    if (running) return;
    running = true;

    close({ restoreFocus: false });

    // From here on nothing from the old expense may write back:
    // scans and participant animations check this.
    expenseEpoch++;

    sync();
    lock();

    let finished = false;
    let dust = null;
    const reduced = reduceMotion();

    const onHidden = () => {
      if (document.visibilityState === 'hidden') finish();
    };

    // Clears the expense once, however we get here: the end of
    // the animation, the safety timer, or the app being hidden.
    function finish() {
      if (finished) return;
      finished = true;

      clearTimeout(safety);
      document.removeEventListener('visibilitychange', onHidden);
      window.removeEventListener('pagehide', finish);

      try {
        resetExpense();
      } finally {
        if (dust) dust.stop();
        unlock();
        reveal(reduced);
        running = false;
        sync();
        welcome(reduced);
      }
    }

    const safety = setTimeout(finish, reduced ? 1500 : 6000);
    document.addEventListener('visibilitychange', onHidden);
    window.addEventListener('pagehide', finish);

    if (reduced) {
      // Both confirmations still happened; only the effect is
      // replaced by a short fade.
      targets().forEach(el => {
        el.style.transition = 'opacity .3s ease';
        el.style.opacity = '0';
      });
      setTimeout(finish, 320);
      return;
    }

    try {
      gauntletPulse();
      dust = Dust.play(targets(), finish);
    } catch (err) {
      finish();
    }
  }

  // The expense panels; only the ones on screen are animated.
  const PANELS = ['acquisition', 'missionDetails', 'squadPanel', 'itemsPanel', 'taxAllocationWrap', 'balanceProtocol', 'summaryWrap', 'bifrostWrap'];

  function targets() {
    const vh = window.innerHeight;
    return PANELS.map($).filter(el => {
      if (!el) return false;
      const r = el.getBoundingClientRect();
      return r.height > 0 && r.bottom > 0 && r.top < vh;
    });
  }

  // The gauntlet answers the snap. Lit: one restrained golden
  // pulse. Dormant: a brief tremor, never a false glow.
  function gauntletPulse() {
    const finale = $('finale');
    if (!finale) return;
    const lit = ['balanced', 'manual'].includes(document.documentElement.dataset.balance);
    finale.classList.remove('snap-emph', 'snap-emph--lit');
    void finale.offsetWidth;
    finale.classList.add('snap-emph');
    if (lit) finale.classList.add('snap-emph--lit');
    setTimeout(() => finale.classList.remove('snap-emph', 'snap-emph--lit'), 1400);
  }

  // The new, empty panels fade in where the old ones turned to
  // dust; the page returns to the first chapter.
  function reveal(reduced) {
    PANELS.map($).forEach(el => {
      if (!el) return;
      el.style.clipPath = '';
      el.style.webkitClipPath = '';
      el.style.willChange = '';
      if (reduced) {
        el.style.transition = '';
        el.style.opacity = '';
        return;
      }
      el.style.transition = 'none';
      el.style.opacity = '0';
    });

    Shell.goTo('acquire');

    if (reduced) return;

    requestAnimationFrame(() => requestAnimationFrame(() => {
      PANELS.map($).forEach(el => {
        if (!el) return;
        el.style.transition = 'opacity .7s ease';
        el.style.opacity = '';
      });
      setTimeout(() => PANELS.map($).forEach(el => { if (el) el.style.transition = ''; }), 800);
    }));
  }

  function welcome(reduced) {
    document.querySelectorAll('.snap-message').forEach(el => el.remove());

    const msg = document.createElement('div');
    msg.className = 'snap-message';
    msg.setAttribute('role', 'status');
    msg.innerHTML = `
      <strong>A new universe awaits.</strong>
      <span>The past has turned to dust. Your next journey begins.</span>
    `;
    document.body.appendChild(msg);

    requestAnimationFrame(() => msg.classList.add('is-on'));
    setTimeout(() => msg.classList.remove('is-on'), reduced ? 3200 : 3400);
    setTimeout(() => msg.remove(), reduced ? 3300 : 4200);

    // Keyboard and screen reader users start at the beginning.
    const start = $('acquisition');
    if (start) {
      if (!start.hasAttribute('tabindex')) start.setAttribute('tabindex', '-1');
      start.focus({ preventScroll: true });
    }
  }


  // ── Dust ────────────────────────────────────────────────────
  // 1. Material map: where the visible panels have text, edges and
  //    surfaces, and their colours (geometry only).
  // 2. Erosion: an organic boundary sweeps diagonally across the
  //    screen; each panel is clipped behind it (clip-path), with
  //    small flake-shaped holes opening just ahead of the edge.
  // 3. Ash: as the boundary passes each mapped point, a flake of
  //    that material breaks off on a small Canvas 2D overlay and
  //    drifts up and away on a gusting wind, smaller dust fading
  //    first, larger fragments travelling further.
  // Everything is bounded: viewport-sized canvas, capped pixel
  // ratio and particle count, one requestAnimationFrame loop.

  const Dust = (() => {

    const PULSE = 420;      // gauntlet pulse before erosion
    const ERODE = 2100;     // boundary sweep
    const TAIL = 800;       // last ash fading out

    // Charcoal → warm grey, dark browns, muted bronze.
    const GREYS = ['#24211f', '#2f2b28', '#3b3632', '#48423d', '#58514a', '#6a625a', '#7e756b', '#958b80'];
    const BROWNS = ['#2e241c', '#3d2f24', '#4f3d2e', '#634c38', '#775c43'];
    const BRONZE = ['#7a6142', '#937650', '#a88a5c'];
    const PALETTE = [...GREYS, ...BROWNS, ...BRONZE];

    const supportsPath = window.CSS && CSS.supports &&
      (CSS.supports('clip-path', 'path(evenodd, "M0 0H1V1Z")') || CSS.supports('-webkit-clip-path', 'path(evenodd, "M0 0H1V1Z")'));

    const rand = (a, b) => a + Math.random() * (b - a);

    function rgba(str) {
      const m = /rgba?\(([^)]+)\)/.exec(str || '');
      if (!m) return null;
      const p = m[1].split(/[\s,/]+/).filter(Boolean).map(Number);
      return { r: p[0], g: p[1], b: p[2], a: p.length > 3 ? p[3] : 1 };
    }

    // Ash tone for a piece of material: its lightness and warmth
    // carry over, its colour does not.
    function toneFor(c) {
      if (Math.random() < 0.06) return GREYS.length + BROWNS.length + ((Math.random() * BRONZE.length) | 0);
      if (!c) return (Math.random() * GREYS.length) | 0;
      const max = Math.max(c.r, c.g, c.b);
      const min = Math.min(c.r, c.g, c.b);
      const lum = (0.3 * c.r + 0.59 * c.g + 0.11 * c.b) / 255;
      const sat = max ? (max - min) / max : 0;
      const shade = Math.min(1, lum * rand(0.55, 1.05) + rand(-0.12, 0.1));
      if (sat > 0.3 && Math.random() < 0.55) {
        return GREYS.length + Math.max(0, Math.min(BROWNS.length - 1, Math.round(shade * (BROWNS.length - 1))));
      }
      return Math.max(0, Math.min(GREYS.length - 1, Math.round(shade * (GREYS.length - 1))));
    }

    // Material points of the visible panels, within the viewport.
    function materials(targets, budget) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const visible = r => r.width > 0 && r.height > 0 && r.bottom > 0 && r.top < vh && r.right > 0 && r.left < vw;
      const clipR = r => ({ l: Math.max(0, r.left), t: Math.max(0, r.top), r: Math.min(vw, r.right), b: Math.min(vh, r.bottom) });

      const text = [];
      const edges = [];
      const fills = [];

      for (const t of targets) {
        // Text lines (positions and colour only).
        const walker = document.createTreeWalker(t, NodeFilter.SHOW_TEXT, {
          acceptNode: n => (n.nodeValue.trim() ? NodeFilter.FILTER_ACCEPT : NodeFilter.FILTER_REJECT)
        });
        let n;
        let count = 0;
        while ((n = walker.nextNode()) && count < 400) {
          const el = n.parentElement;
          if (!el) continue;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none') continue;
          const range = document.createRange();
          range.selectNodeContents(n);
          for (const r of range.getClientRects()) {
            if (!visible(r)) continue;
            text.push({ box: clipR(r), c: rgba(cs.color) });
            count++;
          }
        }

        // Surfaces and edges.
        const els = [t, ...t.querySelectorAll('*')].slice(0, 900);
        for (const el of els) {
          const r = el.getBoundingClientRect();
          if (!visible(r) || r.width * r.height < 60) continue;
          const cs = getComputedStyle(el);
          if (cs.visibility === 'hidden' || cs.display === 'none' || Number(cs.opacity) === 0) continue;

          const bg = rgba(cs.backgroundColor);
          const hasBg = (bg && bg.a > 0.05) || (cs.backgroundImage && cs.backgroundImage !== 'none');
          const media = /^(IMG|SVG|CANVAS|INPUT|BUTTON|TEXTAREA)$/i.test(el.tagName);

          if (hasBg || media) {
            fills.push({ box: clipR(r), c: bg && bg.a > 0.05 ? bg : rgba(cs.color), weight: Math.min(1, (r.width * r.height) / 40000) });
          }

          const bw = parseFloat(cs.borderTopWidth) || 0;
          const bc = rgba(cs.borderTopColor);
          if (bw > 0 && bc && bc.a > 0.08) edges.push({ box: clipR(r), c: bc });
        }
      }

      const points = [];
      const add = (x, y, c, size) => points.push({ x, y, c, size });

      // Budget: text carries most of the dust, then edges, then
      // the surfaces of cards and buttons.
      const nText = text.length ? Math.round(budget * 0.48) : 0;
      const nEdge = edges.length ? Math.round(budget * 0.22) : 0;
      const nFill = budget - nText - nEdge;

      const areaOf = b => Math.max(1, (b.r - b.l) * (b.b - b.t));
      const pick = (list, weightOf) => {
        const total = list.reduce((s, x) => s + weightOf(x), 0);
        let k = Math.random() * total;
        for (const x of list) { k -= weightOf(x); if (k <= 0) return x; }
        return list[list.length - 1];
      };

      const flakeSize = base => (Math.random() < 0.09 ? rand(2.4, 4.6) : base * rand(0.6, 1.4));

      for (let i = 0; i < nText; i++) {
        const { box, c } = pick(text, e => areaOf(e.box));
        const h = box.b - box.t;
        add(rand(box.l, box.r), box.t + h * rand(0.2, 0.85), c, flakeSize(Math.max(0.8, Math.min(2.2, h / 11))));
      }
      for (let i = 0; i < nEdge; i++) {
        const { box, c } = pick(edges, e => (e.box.r - e.box.l + e.box.b - e.box.t));
        const w = box.r - box.l;
        const h = box.b - box.t;
        const along = Math.random() * 2 * (w + h);
        let x;
        let y;
        if (along < w) { x = box.l + along; y = box.t; }
        else if (along < w + h) { x = box.r; y = box.t + along - w; }
        else if (along < 2 * w + h) { x = box.r - (along - w - h); y = box.b; }
        else { x = box.l; y = box.b - (along - 2 * w - h); }
        add(x, y, c, flakeSize(1.2));
      }
      for (let i = 0; i < nFill && fills.length; i++) {
        const { box, c } = pick(fills, f => areaOf(f.box) * (0.3 + f.weight));
        add(rand(box.l, box.r), rand(box.t, box.b), c, flakeSize(1.4));
      }

      return points;
    }

    // An irregular flake: 3–5 points around the centre.
    function shape() {
      const k = 3 + ((Math.random() * 3) | 0);
      const pts = [];
      const start = Math.random() * Math.PI * 2;
      for (let i = 0; i < k; i++) {
        const a = start + (i / k) * Math.PI * 2 + rand(-0.35, 0.35);
        const r = rand(0.55, 1.15);
        pts.push(Math.cos(a) * r, Math.sin(a) * r);
      }
      return pts;
    }

    function play(targets, onDone) {
      const vw = window.innerWidth;
      const vh = window.innerHeight;
      const mobile = Math.min(vw, vh) < 700;
      const dpr = Math.min(window.devicePixelRatio || 1, mobile ? 1.5 : 2);
      const budget = mobile ? 1600 : 3000;

      // The part of the screen the panels actually cover: the
      // boundary sweeps exactly across it, so the whole erosion
      // time is visible.
      const area = targets.reduce((u, el) => {
        const r = el.getBoundingClientRect();
        return {
          l: Math.min(u.l, Math.max(0, r.left)), r: Math.max(u.r, Math.min(vw, r.right)),
          t: Math.min(u.t, Math.max(0, r.top)), b: Math.max(u.b, Math.min(vh, r.bottom))
        };
      }, { l: vw, r: 0, t: vh, b: 0 });
      if (area.r <= area.l || area.b <= area.t) Object.assign(area, { l: 0, r: vw, t: 0, b: vh });

      // Boundary: x reached at progress p for a given y. Bottom
      // left goes first; a fixed ragged profile keeps the edge
      // organic and identical for clipping and for the ash.
      const tilt = 0.34;
      const phase = [rand(0, 6), rand(0, 6), rand(0, 6), rand(0, 6)];
      const amp = mobile ? 16 : 26;
      const rag = y => amp * (
        0.5 * Math.sin(y * 0.019 + phase[0]) +
        0.28 * Math.sin(y * 0.047 + phase[1]) +
        0.14 * Math.sin(y * 0.113 + phase[2]) +
        0.08 * Math.sin(y * 0.29 + phase[3]));
      const x0 = area.l - area.b * tilt - amp - 6;   // p = 0: nothing taken yet
      const x1 = area.r - area.t * tilt + amp + 6;   // p = 1: everything taken
      const span = x1 - x0;
      const frontX = (p, y) => x0 + p * span + y * tilt + rag(y);
      const progressAt = (x, y) => (x - x0 - y * tilt - rag(y)) / span;

      // Material, ordered by when the boundary reaches it.
      const points = materials(targets, budget).map(pt => {
        // Some flakes break away a moment before the edge arrives.
        const early = Math.random() < 0.22 ? rand(0.01, 0.045) : 0;
        return { ...pt, t0: Math.max(0, Math.min(1, progressAt(pt.x, pt.y) - early)), early };
      }).sort((a, b) => a.t0 - b.t0);

      // Overlay canvas: viewport only.
      const canvas = document.createElement('canvas');
      canvas.className = 'snap-canvas';
      canvas.width = Math.round(vw * dpr);
      canvas.height = Math.round(vh * dpr);
      canvas.style.width = `${vw}px`;
      canvas.style.height = `${vh}px`;
      canvas.setAttribute('aria-hidden', 'true');
      document.body.appendChild(canvas);
      const ctx = canvas.getContext('2d');
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

      // No will-change here: promoting the panels to their own
      // layers made the first clip a long GPU stall (measured).
      const boxes = targets.map(el => ({ el, r: el.getBoundingClientRect(), holes: [] }));

      const particles = [];
      let next = 0;
      let raf = 0;
      let stopped = false;
      const start = performance.now();
      let last = start;

      function emit(pt, now, remaining) {
        const size = pt.size;
        const big = size > 2.3;
        // Smaller dust fades sooner; everything has faded by the end.
        const life = Math.min(remaining, big ? rand(1.4, 2.2) : size > 1.4 ? rand(1.0, 1.7) : rand(0.65, 1.2));
        const z = rand(0.7, 1.2);
        particles.push({
          x: pt.x + rand(-1, 1),
          y: pt.y + rand(-1, 1),
          vx: rand(-8, 26),
          vy: -rand(2, 22),
          // Each flake has its own drift and its own gusts, so
          // ash never moves as one block.
          dx: rand(55, 105),
          dy: -rand(30, 72),
          ph: rand(0, 6.3),
          fq: rand(1.2, 3.4),
          gust: rand(18, 46),
          size,
          life,
          born: now,
          z,
          tone: toneFor(pt.c),
          alpha: rand(0.55, 0.95) * (0.75 + 0.25 * z),
          rot: rand(0, Math.PI * 2),
          spin: rand(-3, 3),
          shape: size >= 1.6 ? shape() : null,
          drag: big ? 1.1 : size > 1.4 ? 1.8 : 2.8
        });

        // A flake leaving ahead of the edge leaves a hole behind.
        if (pt.early && supportsPath) {
          for (const b of boxes) {
            if (pt.x >= b.r.left && pt.x <= b.r.right && pt.y >= b.r.top && pt.y <= b.r.bottom) {
              b.holes.push({ x: pt.x - b.r.left, y: pt.y - b.r.top, s: Math.max(1.6, size * 1.6), pts: shape() });
              break;
            }
          }
        }
      }

      // The surviving part of each panel: right of the boundary,
      // minus the holes that have not yet been overtaken.
      function clip(p) {
        for (const b of boxes) {
          const { r } = b;
          if (p >= 1.02) {
            b.el.style.clipPath = 'inset(0 0 100% 0)';
            b.el.style.webkitClipPath = 'inset(0 0 100% 0)';
            continue;
          }

          const y0 = Math.max(r.top, -10);
          const y1 = Math.min(r.bottom, vh + 10);
          const step = 12;
          const pts = [];
          for (let y = y0; y <= y1 + step - 1; y += step) {
            const yy = Math.min(y, y1);
            pts.push([frontX(p, yy) - r.left, yy - r.top]);
          }
          // Off-screen parts of the panel follow the nearest edge.
          pts[0] = [pts[0][0], 0];
          pts.push([pts[pts.length - 1][0], r.height]);

          const far = r.width + 60;
          b.holes = b.holes.filter(h => frontX(p, h.y + r.top) - r.left < h.x - h.s);

          let d;
          if (supportsPath) {
            d = `M${far} 0L${pts.map(([x, y]) => `${x.toFixed(1)} ${y.toFixed(1)}`).join('L')}L${far} ${r.height.toFixed(1)}Z`;
            for (const h of b.holes.slice(-90)) {
              d += 'M' + [0, 2, 4].concat(h.pts.length > 6 ? [6] : []).concat(h.pts.length > 8 ? [8] : [])
                .map(i => `${(h.x + h.pts[i] * h.s).toFixed(1)} ${(h.y + h.pts[i + 1] * h.s).toFixed(1)}`).join('L') + 'Z';
            }
            const v = `path(evenodd, "${d}")`;
            b.el.style.clipPath = v;
            b.el.style.webkitClipPath = v;
          } else {
            const poly = [[far, 0], ...pts, [far, r.height]].map(([x, y]) => `${x.toFixed(1)}px ${y.toFixed(1)}px`).join(',');
            b.el.style.clipPath = `polygon(${poly})`;
            b.el.style.webkitClipPath = `polygon(${poly})`;
          }
        }
      }

      function frame(now) {
        if (stopped) return;
        const dt = Math.min(0.05, (now - last) / 1000);
        last = now;
        const t = now - start - PULSE;
        const T = now / 1000;

        if (t >= 0) {
          const lin = Math.min(1, t / ERODE);
          // Hesitant ignition, then a steady burn across.
          const p = 0.55 * lin + 0.45 * (0.5 - 0.5 * Math.cos(Math.PI * lin));
          const pc = p * 1.02;

          const remaining = Math.max(0.35, (ERODE + TAIL - t) / 1000);
          while (next < points.length && points[next].t0 <= pc) emit(points[next++], now, remaining);
          clip(pc);
        }

        // Wind: drifting up and to the right, in gusts.
        ctx.clearRect(0, 0, vw, vh);
        const buckets = PALETTE.map(() => []);

        for (let i = particles.length - 1; i >= 0; i--) {
          const q = particles[i];
          const age = (now - q.born) / 1000;
          if (age >= q.life) { particles.splice(i, 1); continue; }

          // Wind: up and to the right, stronger as the flake rises
          // free, with gusts of its own and a shared slow swell.
          const lift = 1 + 0.6 * Math.min(1, age / 0.9);
          const swell = 14 * Math.sin(T * 1.1 + q.y * 0.006);
          const wx = (q.dx * lift + swell + q.gust * Math.sin(T * q.fq + q.ph)) * q.z;
          const wy = (q.dy * lift + 0.6 * q.gust * Math.cos(T * q.fq * 1.3 + q.ph)) * q.z;
          const k = Math.min(1, dt * q.drag);
          q.vx += (wx - q.vx) * k;
          q.vy += (wy - q.vy) * k;
          q.x += q.vx * dt;
          q.y += q.vy * dt;
          q.rot += q.spin * dt;

          const f = age / q.life;
          q.a = q.alpha * Math.min(1, age / 0.06) * (1 - Math.pow(f, 1.6));
          q.s = q.size * (1 - 0.4 * f) * (0.8 + 0.25 * q.z);
          buckets[q.tone].push(q);
        }

        for (let b = 0; b < buckets.length; b++) {
          const list = buckets[b];
          if (!list.length) continue;
          ctx.fillStyle = PALETTE[b];
          for (const q of list) {
            ctx.globalAlpha = q.a;
            if (!q.shape) {
              ctx.fillRect(q.x - q.s / 2, q.y - q.s / 2, q.s, q.s * 0.8);
              continue;
            }
            const c = Math.cos(q.rot);
            const s = Math.sin(q.rot);
            const sh = q.shape;
            ctx.beginPath();
            for (let j = 0; j < sh.length; j += 2) {
              const px = q.x + (sh[j] * c - sh[j + 1] * s) * q.s;
              const py = q.y + (sh[j] * s + sh[j + 1] * c) * q.s;
              if (j) ctx.lineTo(px, py); else ctx.moveTo(px, py);
            }
            ctx.fill();
          }
        }
        ctx.globalAlpha = 1;

        if (t >= ERODE + TAIL || (t >= ERODE && !particles.length)) {
          stop();
          onDone();
          return;
        }

        raf = requestAnimationFrame(frame);
      }

      function stop() {
        if (stopped) return;
        stopped = true;
        cancelAnimationFrame(raf);
        particles.length = 0;
        canvas.remove();
      }

      raf = requestAnimationFrame(frame);

      return { stop };
    }

    return { play };
  })();


  return {
    open,
    sync,
    get running() {
      return running;
    }
  };

})();
