
// ============================================================
// SPLITFINITY — GEMSTONE COMPONENT
// One faceted geometry for every stone. Colour comes from the
// --gem custom property, so all six stones share the same cut.
// ============================================================

'use strict';

const Gem = (() => {

  const CX = 50;
  const CY = 65;

  // Girdle outline: an elongated ten-sided oval cut.
  const OUTER = [
    [50, 3], [78, 14], [93, 42], [93, 88], [78, 116],
    [50, 127], [22, 116], [7, 88], [7, 42], [22, 14]
  ];

  const scale = (p, k) => [
    CX + (p[0] - CX) * k,
    CY + (p[1] - CY) * k
  ];

  const TABLE = OUTER.map(p => scale(p, 0.54));
  const CULET = OUTER.map(p => scale(p, 0.2));

  const pts = poly => poly
    .map(p => `${+p[0].toFixed(1)},${+p[1].toFixed(1)}`)
    .join(' ');

  // Light falls from the upper left.
  const LIGHT = (() => {
    const x = -0.5;
    const y = -0.86;
    const l = Math.hypot(x, y);
    return [x / l, y / l];
  })();

  function lightFor(poly) {
    const cx = poly.reduce((s, p) => s + p[0], 0) / poly.length;
    const cy = poly.reduce((s, p) => s + p[1], 0) / poly.length;
    const dx = cx - CX;
    const dy = cy - CY;
    const l = Math.hypot(dx, dy) || 1;

    return (dx / l) * LIGHT[0] + (dy / l) * LIGHT[1];
  }

  // Facet data is kept too, so other renderers (the PDF report)
  // can draw exactly the same cut.
  const FACET_DATA = [];

  // Positive values lighten a facet, negative values darken it.
  function facet(poly, value) {
    FACET_DATA.push({ poly, value });

    const opacity = Math.min(0.5, Math.abs(value) * 0.62);

    if (opacity < 0.02) {
      return `<polygon points="${pts(poly)}" fill="none"/>`;
    }

    return `<polygon points="${pts(poly)}" fill="${value > 0 ? '#fff' : '#000'}" fill-opacity="${opacity.toFixed(3)}"/>`;
  }

  const facets = [];

  for (let i = 0; i < OUTER.length; i++) {
    const j = (i + 1) % OUTER.length;
    const s = lightFor([OUTER[i], OUTER[j], TABLE[j], TABLE[i]]);

    // Crown facets, split so neighbouring halves catch light differently.
    facets.push(facet([OUTER[i], OUTER[j], TABLE[i]], s * 0.6 + 0.1));
    facets.push(facet([OUTER[j], TABLE[j], TABLE[i]], s * 0.6 - 0.1));

    // Pavilion facets seen through the table reflect the opposite way.
    facets.push(facet(
      [TABLE[i], TABLE[j], CULET[j], CULET[i]],
      -s * 0.32 + (i % 2 ? 0.07 : -0.07)
    ));
  }

  facets.push(facet(CULET, 0.16));

  const OUTLINE = pts(OUTER);

  const BODY =
    `<polygon class="gem-base" points="${OUTLINE}"/>` +
    `<g class="gem-facets" stroke="#fff" stroke-opacity=".2" stroke-width=".55" stroke-linejoin="round">${facets.join('')}</g>` +
    `<ellipse class="gem-core" cx="50" cy="66" rx="25" ry="31" fill="url(#gemCore)"/>` +
    `<polygon points="${OUTLINE}" fill="url(#gemDepth)"/>` +
    `<g clip-path="url(#gemClip)"><g transform="rotate(24 50 65)"><rect class="gem-sweep" x="-30" y="-50" width="34" height="230" fill="url(#gemSweep)"/></g></g>` +
    `<polygon class="gem-rim" points="${OUTLINE}" fill="none" stroke="#fff" stroke-opacity=".55" stroke-width="1.6" stroke-linejoin="round"/>` +
    `<path class="gem-glint" d="M33 21l2.2 7.3 7.3 2.2-7.3 2.2L33 40l-2.2-7.3-7.3-2.2 7.3-2.2z" fill="#fff"/>`;


  // Shared gradients and clip path, added to the page once.
  function injectDefs() {
    if (document.getElementById('gemDefs')) return;

    const holder = document.createElement('div');

    holder.innerHTML =
      `<svg id="gemDefs" width="0" height="0" style="position:absolute;width:0;height:0" aria-hidden="true" focusable="false"><defs>` +
      `<clipPath id="gemClip"><polygon points="${OUTLINE}"/></clipPath>` +
      `<radialGradient id="gemCore" cx="50%" cy="50%" r="50%">` +
      `<stop offset="0" stop-color="#fff" stop-opacity=".95"/>` +
      `<stop offset=".35" stop-color="#fff" stop-opacity=".42"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></radialGradient>` +
      `<radialGradient id="gemDepth" cx="42%" cy="36%" r="78%">` +
      `<stop offset="0" stop-color="#000" stop-opacity="0"/>` +
      `<stop offset=".55" stop-color="#000" stop-opacity="0"/>` +
      `<stop offset="1" stop-color="#000" stop-opacity=".55"/></radialGradient>` +
      `<linearGradient id="gemSweep" x1="0" x2="1" y1="0" y2="0">` +
      `<stop offset="0" stop-color="#fff" stop-opacity="0"/>` +
      `<stop offset=".5" stop-color="#fff" stop-opacity=".85"/>` +
      `<stop offset="1" stop-color="#fff" stop-opacity="0"/></linearGradient>` +
      `</defs></svg>`;

    document.body.prepend(holder.firstChild);
  }


  // Stable pseudo-random animation offset, so stones do not
  // float in sync and do not jump when a list re-renders.
  function delayFor(seed) {
    let h = 0;
    const s = String(seed || Math.random());

    for (let i = 0; i < s.length; i++) {
      h = (h * 31 + s.charCodeAt(i)) | 0;
    }

    return -((Math.abs(h) % 600) / 100);
  }


  /**
   * Gem markup.
   * options.size: xs | sm | md | lg | xl
   * options.on:   lit (default) or dimmed
   * options.live: floating, breathing, moving reflections
   * options.seed: keeps animation timing stable across renders
   * options.cls:  extra classes
   */
  function html(color, options = {}) {
    const classes = [
      'gem',
      `gem--${options.size || 'md'}`,
      options.on === false ? 'is-off' : 'is-on'
    ];

    if (options.live) classes.push('is-live');
    if (options.cls) classes.push(options.cls);

    const delay = delayFor(options.seed ?? color).toFixed(2);

    return `<span class="${classes.join(' ')}" style="--gem:${color};--d:${delay}s" aria-hidden="true">` +
      `<span class="gem-aura"></span>` +
      `<svg class="gem-svg" viewBox="0 0 100 130" focusable="false">${BODY}</svg>` +
      `</span>`;
  }


  // Replace <span data-gem="#hex" data-size="lg" data-live> placeholders.
  function hydrate(root = document) {
    root.querySelectorAll('[data-gem]').forEach((el, index) => {
      el.outerHTML = html(el.dataset.gem, {
        size: el.dataset.size,
        live: 'live' in el.dataset,
        on: el.dataset.on !== 'false',
        seed: el.dataset.seed || `${el.dataset.gem}${index}`,
        cls: el.className
      });
    });
  }


  function setOn(el, on) {
    if (!el) return;
    el.classList.toggle('is-on', on);
    el.classList.toggle('is-off', !on);
  }


  // Energy pulse: a brief flare and an expanding ring.
  function pulse(el) {
    if (!el) return;

    const ring = document.createElement('span');
    ring.className = 'gem-ring';
    ring.addEventListener('animationend', () => ring.remove());
    el.appendChild(ring);

    el.classList.remove('is-flash');
    void el.offsetWidth;
    el.classList.add('is-flash');
  }


  // The stone's geometry in its 100 x 130 box, for static
  // renderers. Facet values: positive lightens, negative darkens.
  const GEOMETRY = Object.freeze({
    width: 100,
    height: 130,
    outer: OUTER,
    table: TABLE,
    culet: CULET,
    facets: FACET_DATA
  });

  return { html, hydrate, injectDefs, setOn, pulse, GEOMETRY };

})();
