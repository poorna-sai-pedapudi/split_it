
// ============================================================
// SPLITFINITY — FINALE GAUNTLET
// The supplied Infinity Gauntlet at the end of the page, in two
// illumination states (assets/artwork/web/gauntlet-*.webp, both
// normalised with one shared crop, scale and canvas).
//
//   • Dormant unless the existing balance check says the bill
//     balances: html[data-balance] is "balanced" (receipt
//     verified) or "manual" (allocations balance, no receipt
//     total). Nothing is calculated here.
//   • Every layer sits in the same box at the same size, so the
//     states only ever cross-fade; nothing moves.
//   • Lighting: six copies of the lit image, each masked to one
//     stone, fade in one after another (blue, purple, red,
//     orange, green, then the yellow stone last), then the
//     whole lit image settles in with one golden pulse.
//   • The sequence plays once per balanced period, when the
//     gauntlet is in view. A change that breaks the balance
//     cancels anything pending and fades every stone out.
//   • Reduced motion: the correct end state, without animation.
// ============================================================

'use strict';

const Finale = (() => {

  const LIT_STATES = new Set(['balanced', 'manual']);

  // Stone centres and mask radii as fractions of the canvas,
  // measured by diffing the two supplied images.
  const STONES = [
    { name: 'space',   x: 0.5005, y: 0.2486, r: 0.05 },   // blue
    { name: 'power',   x: 0.5780, y: 0.2689, r: 0.05 },   // purple
    { name: 'reality', x: 0.4146, y: 0.2539, r: 0.05 },   // red
    { name: 'soul',    x: 0.3454, y: 0.2840, r: 0.05 },   // orange
    { name: 'time',    x: 0.6887, y: 0.3961, r: 0.05 },   // green
    { name: 'mind',    x: 0.4583, y: 0.3916, r: 0.085 }   // yellow
  ];

  const MIND = STONES[STONES.length - 1];

  const pct = v => `${(v * 100).toFixed(2)}%`;

  const layer = (cls, file, style = '') =>
    `<img class="gx-img ${cls}" src="${Artifacts.src(file)}" alt="" width="768" height="768" draggable="false" decoding="async" fetchpriority="low"${style ? ` style="${style}"` : ''}>`;

  function markup() {
    return `
      <span class="gx-aura"></span>
      ${layer('gx-base', 'gauntlet-no-shine')}
      ${STONES.map((s, i) => layer('gx-stone', 'gauntlet-shine',
        `--x:${pct(s.x)};--y:${pct(s.y)};--r:${pct(s.r)};--i:${i}`)).join('')}
      ${layer('gx-full', 'gauntlet-shine')}
      <span class="gx-pulse" style="--x:${pct(MIND.x)};--y:${pct(MIND.y)}"></span>
    `;
  }


  let root = null;
  let ready = false;     // both states decoded
  let visible = false;   // mostly in view
  let lit = false;       // .is-lit applied

  const reduceMotion = () =>
    window.matchMedia('(prefers-reduced-motion: reduce)').matches;

  const wantsLight = () =>
    LIT_STATES.has(document.documentElement.dataset.balance);


  function sync() {
    if (!root) return;

    if (!wantsLight()) {
      if (lit) {
        // Dropping the class cancels any stone still waiting on
        // its delay; lit stones fade straight back out.
        root.classList.remove('is-lit');
        lit = false;
      }
      root.dataset.state = 'dormant';
      return;
    }

    if (lit || !ready) return;

    if (visible || reduceMotion()) {
      root.classList.add('is-lit');
      lit = true;
      root.dataset.state = 'lit';
    } else {
      // Balanced, but the gauntlet is not on screen yet: the
      // sequence waits until it is.
      root.dataset.state = 'pending';
    }
  }


  function init() {
    root = document.getElementById('finaleArt');

    if (!root || typeof Artifacts === 'undefined') return;

    root.innerHTML = markup();
    root.dataset.state = 'dormant';

    // Both states are loaded and decoded before the first
    // change, so the cross-fade never flickers.
    const images = [...root.querySelectorAll('.gx-base, .gx-full')];

    const loaded = image => new Promise((ok, fail) => {
      const done = () => {
        // decode() can reject on some browsers for an image that
        // did load; a loaded image is good enough.
        const decoded = image.decode ? image.decode().catch(() => {}) : Promise.resolve();
        decoded.then(() => (image.naturalWidth ? ok() : fail()));
      };

      if (image.complete) {
        done();
      } else {
        image.addEventListener('load', done, { once: true });
        image.addEventListener('error', fail, { once: true });
      }
    });

    Promise.all(images.map(loaded)).then(() => {
      ready = true;
      sync();
    }, () => {
      // Artwork not available (kept out of the repository).
      root.classList.add('is-missing');
    });

    if ('IntersectionObserver' in window) {
      new IntersectionObserver(entries => {
        entries.forEach(entry => {
          visible = entry.isIntersecting && entry.intersectionRatio >= 0.35;
        });
        sync();
      }, { threshold: [0, 0.35, 0.7] }).observe(root);
    } else {
      visible = true;
    }

    // app.js publishes every balance result on <html>. The same
    // value written again (any re-render) changes nothing here.
    new MutationObserver(sync).observe(document.documentElement, {
      attributes: true,
      attributeFilter: ['data-balance']
    });

    sync();
  }


  return { init };

})();
