
// ============================================================
// SPLITFINITY — ARTIFACTS
// The supplied transparent artwork that dresses each scene:
//   New York   — Eye of Agamotto · Iron Spider mask
//   Wakanda    — Black Panther helmet · Captain America shield
//   Titan      — Iron Man helmet · Star-Lord helmet
//   Nidavellir — Stormbreaker · Groot
// plus the golden Avengers emblem at the centre of the hero
// orbit. The hammer in the navigation is still drawn as SVG.
//
// Images come from assets/artwork/web: copies normalised from
// assets/artwork/transparent onto one square transparent canvas,
// subject centred and filling 92% of its longest side, so every
// piece can be sized the same way in CSS. The originals are
// never loaded.
//
// Effects are small CSS layers around the image (glows, rings,
// a sheen) and never cover the artwork itself. If an image is
// missing (the artwork is kept out of the repository), its
// placeholder simply hides, with no broken-image icon.
// ============================================================

'use strict';

const Artifacts = (() => {

  const ART_VERSION = '20261204-art1';
  const ART_PATH = '/assets/artwork/web/';

  const src = file => `${ART_PATH}${file}.webp?v=${ART_VERSION}`;

  // Square canvas, 512px (2x+ for every size it is shown at).
  const img = (file, { eager = false } = {}) =>
    `<img class="art-img" src="${src(file)}" alt="" width="512" height="512" draggable="false" decoding="async"${eager ? ' fetchpriority="high"' : ' loading="lazy"'}>`;

  // Anchors are fractions of the normalised canvas, measured
  // from the images themselves.
  const at = (x, y) => `--x:${(x * 100).toFixed(1)}%;--y:${(y * 100).toFixed(1)}%`;

  const wrap = (key, body) =>
    `<span class="art art--img art--${key}">${body}</span>`;


  // Eye of Agamotto: slow spell rings behind, the green orb
  // breathing in front.
  const amulet = () => wrap('amulet', `
    <svg class="fx-rings" viewBox="0 0 100 100" aria-hidden="true" focusable="false">
      <circle class="fx-ring fx-ring--a" cx="50" cy="50" r="46" pathLength="100"/>
      <circle class="fx-ring fx-ring--b" cx="50" cy="50" r="40" pathLength="100"/>
    </svg>
    ${img('eye-of-agamotto')}
    <span class="fx-glow fx-orb" style="${at(0.4313, 0.519)}"></span>
  `);

  // Iron Spider mask: red ambient light behind.
  const visor = () => wrap('visor', `
    <span class="fx-ambient"></span>
    ${img('spider-man')}
  `);

  // Black Panther helmet: vibranium light around the silhouette.
  const mask = () => wrap('mask', `
    <span class="fx-ambient"></span>
    ${img('black-panther')}
  `);

  // Captain America shield: a metallic sheen clipped to the
  // shield itself. It stays upright; only the light moves.
  const shield = () => wrap('shield', `
    <span class="fx-ambient"></span>
    ${img('caps-shield')}
    <span class="fx-sheen" style="--mask:url('${src('caps-shield')}')"><i></i></span>
  `);

  // Iron Man helmet: blue-white light in the eye slits.
  const helm = () => wrap('helm', `
    ${img('iron-man')}
    <span class="fx-glow fx-eye" style="${at(0.35, 0.516)}"></span>
    <span class="fx-glow fx-eye" style="${at(0.646, 0.517)};--d:-.4s"></span>
  `);

  // Star-Lord helmet: red energy in both lenses.
  const dome = () => wrap('dome', `
    ${img('star-lord')}
    <span class="fx-glow fx-lens" style="${at(0.3474, 0.3679)}"></span>
    <span class="fx-glow fx-lens" style="${at(0.6624, 0.3697)};--d:-1.1s"></span>
  `);

  // Stormbreaker: the image already carries its lightning; a
  // faint, irregular blue-white flicker behind it is all.
  const axe = () => wrap('axe', `
    <span class="fx-storm"></span>
    ${img('stormbreaker')}
  `);

  // Groot: soft natural light behind.
  const totem = () => wrap('totem', `
    <span class="fx-ambient"></span>
    ${img('groot')}
  `);

  // Golden Avengers emblem at the centre of the orbit. It is
  // stationary; the stones orbit around it.
  const emblem = () => wrap('emblem', img('avengers-a', { eager: true }));


  // ── Mjolnir: the seventh navigation icon (SVG) ──────────────
  // Drawn upright around the origin, then tilted 40° so the
  // head sits upper right and the long leather handle runs to
  // the lower left. Lightning is drawn untilted, around it, and
  // only shows while Export & Share is the active section.

  let uid = 0;

  const stops = list => list
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`)
    .join('');

  const lin = (id, list, x2 = 1, y2 = 1, x1 = 0, y1 = 0) =>
    `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;

  const svg = (cls, view, body) =>
    `<svg class="art ${cls}" viewBox="${view}" aria-hidden="true" focusable="false">${body}</svg>`;

  // Leather wrap: diagonal seams down the handle.
  function wraps(top, bottom, half) {
    let d = '';
    for (let y = top; y < bottom - 0.5; y += 2.1) {
      d += `M${-half} ${(y + 1.5).toFixed(1)} L${half} ${y.toFixed(1)} `;
    }
    return d;
  }

  function hammer(p) {
    const H = 2.4;   // half the handle's width

    // Upright hammer, origin at its centre.
    const body = `
      <!-- handle: dark leather -->
      <rect x="${-H}" y="-8" width="${H * 2}" height="32.4" rx=".8" fill="url(#${p}lea)" stroke="#120802" stroke-width=".5"/>
      <path d="${wraps(-7.5, 23.8, H)}" stroke="#1a0c04" stroke-width=".7" fill="none"/>
      <path d="${wraps(-7.1, 23.8, H)}" stroke="#a7724a" stroke-width=".3" fill="none" opacity=".55"/>

      <!-- silver bands -->
      <rect x="${-H - .5}" y="-1.4" width="${H * 2 + 1}" height="1.9" rx=".4" fill="url(#${p}band)" stroke="#2a3038" stroke-width=".35"/>
      <rect x="${-H - .5}" y="18.6" width="${H * 2 + 1}" height="1.9" rx=".4" fill="url(#${p}band)" stroke="#2a3038" stroke-width=".35"/>

      <!-- pommel and wrist strap -->
      <path d="M1.2 27.8 C 3.2 31.6 6.8 33.4 8 31.8 C 9 30.4 5.8 28.8 2.8 26.8" fill="none" stroke="#3b200d" stroke-width="1.5" stroke-linecap="round"/>
      <path d="M1.6 28 C 3.4 31 6.4 32.6 7.4 31.6" fill="none" stroke="#9a6438" stroke-width=".4" stroke-linecap="round" opacity=".7"/>
      <path d="M-3.4 24.4 L3.4 24.4 L3 28 Q0 29.6 -3 28 Z" fill="url(#${p}band)" stroke="#20262d" stroke-width=".45"/>
      <circle cx="0" cy="26.4" r=".8" fill="#20262d"/>

      <!-- collar under the head -->
      <path d="M-4.4 -10.2 L4.4 -10.2 L3.2 -7.4 L-3.2 -7.4 Z" fill="url(#${p}band)" stroke="#20262d" stroke-width=".45"/>

      <!-- head: block with bevelled edges -->
      <path d="M-11 -25 L11 -25 L13.4 -22.6 L13.4 -12.4 L11 -10 L-11 -10 L-13.4 -12.4 L-13.4 -22.6 Z" fill="#3c444e" stroke="#151a20" stroke-width=".6" stroke-linejoin="round"/>
      <path d="M-11 -25 L11 -25 L13.4 -22.6 L10.6 -21.8 L-10.6 -21.8 L-13.4 -22.6 Z" fill="url(#${p}top)"/>
      <path d="M-13.4 -12.4 L-10.6 -13.2 L10.6 -13.2 L13.4 -12.4 L11 -10 L-11 -10 Z" fill="#252b33"/>
      <path d="M13.4 -22.6 L13.4 -12.4 L10.6 -13.2 L10.6 -21.8 Z" fill="url(#${p}end)"/>
      <path d="M-13.4 -22.6 L-10.6 -21.8 L-10.6 -13.2 L-13.4 -12.4 Z" fill="#6d7681"/>
      <rect x="-10.6" y="-21.8" width="21.2" height="8.6" fill="url(#${p}face)"/>

      <!-- Nordic engraving: a knot at the centre, runic bands at the ends -->
      <g fill="none" stroke-linecap="round" stroke-linejoin="round">
        <g stroke="#2b323b" stroke-width=".55">
          <path d="M0 -20.4 L3 -17.5 L0 -14.6 L-3 -17.5 Z M-1.6 -19 L1.6 -16 M1.6 -19 L-1.6 -16"/>
          <path d="M-8.6 -20.6 L-8.6 -14.4 M-6.6 -20.6 L-6.6 -14.4 M-8.6 -17.5 L-6.6 -19.2 M-8.6 -15.8 L-6.6 -17.5"/>
          <path d="M8.6 -20.6 L8.6 -14.4 M6.6 -20.6 L6.6 -14.4 M8.6 -17.5 L6.6 -19.2 M8.6 -15.8 L6.6 -17.5"/>
        </g>
        <g stroke="#ffffff" stroke-width=".3" opacity=".45" transform="translate(.35 .35)">
          <path d="M0 -20.4 L3 -17.5 L0 -14.6 L-3 -17.5 Z"/>
          <path d="M-8.6 -20.6 L-8.6 -14.4 M8.6 -20.6 L8.6 -14.4"/>
        </g>
      </g>

      <!-- brightens when active -->
      <path class="mj-shine" d="M-11 -25 L11 -25 L13.4 -22.6 L13.4 -12.4 L11 -10 L-11 -10 L-13.4 -12.4 L-13.4 -22.6 Z" fill="url(#${p}glint)"/>
      <path d="M-10 -24.2 L10.4 -24.2" stroke="#ffffff" stroke-width=".55" stroke-linecap="round" opacity=".85"/>
    `;

    // Branching arcs in screen space, around the tilted hammer.
    const bolts = `
      <g class="mj-bolts" fill="none" stroke-linecap="round" stroke-linejoin="round">
        <path class="mj-bolt" style="--b:0" d="M30.4 0.8 L32.6 2.6 L34.2 2.2 L35.8 4.6 L37.8 4.6 L39.2 7 L41.2 7.6 L42.4 9.8 L44.8 10.6 M37.8 4.6 L39.4 2.6 L39 1.2"/>
        <path class="mj-bolt" style="--b:1" d="M23.4 10.8 L21.6 13.4 L22.8 14.6 L20.8 17.6 L22.6 18.8 L23.4 22.2 M21.6 13.4 L19 13.6 L18 15.2"/>
        <path class="mj-bolt" style="--b:2" d="M41 21.2 L42.8 23.6 L41.8 24.6 L44.2 27.4 L43.2 28.4 L45.4 31 M42.8 23.6 L45.4 22.8 L46.4 24"/>
        <path class="mj-bolt" style="--b:3" d="M26.6 26 L25.2 28.8 L26.4 29.4 L23.8 32.4 L24.8 33.2 L22.2 36.4 M25.2 28.8 L27.8 30 L28.2 31.8"/>
      </g>
    `;

    return svg('art-hammer', '0 0 48 48', `
      <defs>
        ${lin(`${p}lea`, [[0, '#1c0e05'], [0.35, '#5a3418'], [0.55, '#6e4220'], [1, '#1c0e05']], 1, 0)}
        ${lin(`${p}band`, [[0, '#7c8691'], [0.45, '#f4f7fa'], [0.6, '#c3cbd4'], [1, '#59626d']], 1, 0)}
        ${lin(`${p}top`, [[0, '#ffffff'], [1, '#aeb7c1']], 0, 1)}
        ${lin(`${p}end`, [[0, '#8a939d'], [1, '#3f4750']], 1, 0)}
        ${lin(`${p}face`, [[0, '#cfd6dd'], [0.28, '#9ba5b0'], [0.42, '#e6ebef'], [0.5, '#a3adb8'], [0.78, '#6c7681'], [1, '#98a2ad']], 1, 1)}
        ${lin(`${p}glint`, [[0, '#ffffff', 0], [0.45, '#e8f6ff', 0.75], [0.55, '#ffffff', 0.9], [1, '#ffffff', 0]], 1, 1)}
      </defs>
      <g class="mj-hammer" transform="translate(25.9 22.2) rotate(40) scale(.755)">${body}</g>
      ${bolts}
    `);
  }


  const BUILDERS = {
    amulet,
    visor,
    mask,
    shield,
    helm,
    dome,
    axe,
    totem,
    emblem,
    hammer
  };


  function html(name) {
    const build = BUILDERS[name];
    return build ? build(`af${uid++}-`) : '';
  }


  // A missing image hides its placeholder instead of showing a
  // broken-image icon. (The error event is queued as a task, so
  // a listener added right after insertion never misses it.)
  function guard(el) {
    el.querySelectorAll('.art-img').forEach(image => {
      image.addEventListener('error', () => el.classList.add('is-missing'), { once: true });
    });
  }


  // Fills every [data-artifact] placeholder under root.
  function mount(root = document) {
    root.querySelectorAll('[data-artifact]').forEach(el => {
      if (el.dataset.mounted) return;
      el.innerHTML = html(el.dataset.artifact);
      el.dataset.mounted = '1';
      el.dataset.key = el.dataset.artifact;
      guard(el);
    });
  }


  return { html, mount, src, NAMES: Object.keys(BUILDERS) };

})();
