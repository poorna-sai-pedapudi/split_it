
// ============================================================
// SPLITFINITY — FINALE RELIC
// An original golden relic holding all six stones, at the very
// end of the page.
//
//   • When it scrolls into view the stones light one by one and
//     energy runs between them (once; it then stays lit).
//   • The centre infinity mark only ignites, and the energy only
//     keeps circulating, while the bill is actually verified as
//     balanced (html[data-balance="balanced"], set by app.js).
//     An unbalanced bill never looks "complete" here.
//   • Ambient motion is CSS only and pauses off-screen.
// ============================================================

'use strict';

const Finale = (() => {

  const C = 150;
  const R = 70;

  // Same order and colours as the Balance Protocol's six slots.
  const STONES = ['#499BFF', '#FFD84B', '#FF5151', '#B76AFF', '#41E58A', '#FF963D'];

  const f = v => +v.toFixed(1);

  const at = (i, r) => {
    const a = -Math.PI / 2 + (i / 6) * Math.PI * 2;
    return [C + Math.cos(a) * r, C + Math.sin(a) * r];
  };


  // Eight-sided faceted stone in its gold setting.
  function stone(i, color) {
    const [x, y] = at(i, R);
    const outer = [];
    const table = [];

    for (let k = 0; k < 8; k++) {
      const a = (k / 8) * Math.PI * 2 + Math.PI / 8;
      outer.push([x + Math.cos(a) * 11, y + Math.sin(a) * 13]);
      table.push([x + Math.cos(a) * 5.2, y + Math.sin(a) * 6.2]);
    }

    const pts = list => list.map(([px, py]) => `${f(px)},${f(py)}`).join(' ');

    let facets = '';
    for (let k = 0; k < 8; k++) {
      const j = (k + 1) % 8;
      const shade = Math.cos((k / 8) * Math.PI * 2 + 2.4);
      facets += `<polygon points="${pts([outer[k], outer[j], table[j], table[k]])}" fill="${shade > 0 ? '#fff' : '#000'}" fill-opacity="${f(Math.abs(shade) * 0.3)}"/>`;
    }

    return `
      <g class="rl-stone" style="--i:${i};--c:${color}">
        <circle class="rl-stone-glow" cx="${f(x)}" cy="${f(y)}" r="26" fill="url(#rlGlow${i})"/>
        <circle cx="${f(x)}" cy="${f(y)}" r="18" fill="url(#rlGold)" stroke="#3a2606" stroke-width="1.2"/>
        <circle cx="${f(x)}" cy="${f(y)}" r="15" fill="#140c02"/>
        <polygon class="rl-gem" points="${pts(outer)}" fill="url(#rlGem${i})" stroke="#000" stroke-opacity=".5" stroke-width=".8"/>
        ${facets}
        <polygon points="${pts(table)}" fill="#ffffff" fill-opacity=".22"/>
        <ellipse cx="${f(x - 3.5)}" cy="${f(y - 5)}" rx="3" ry="1.8" fill="#fff" opacity=".85" transform="rotate(-30 ${f(x - 3.5)} ${f(y - 5)})"/>
      </g>`;
  }


  function art() {
    let rays = '';
    for (let k = 0; k < 24; k++) {
      const a = (k / 24) * Math.PI * 2;
      const long = k % 2 === 0;
      const r2 = long ? 138 : 128;
      const w = long ? 0.06 : 0.04;
      rays += `<path d="M${f(C + Math.cos(a - w) * 114)} ${f(C + Math.sin(a - w) * 114)} L${f(C + Math.cos(a) * r2)} ${f(C + Math.sin(a) * r2)} L${f(C + Math.cos(a + w) * 114)} ${f(C + Math.sin(a + w) * 114)} Z"/>`;
    }

    let ticks = '';
    for (let k = 0; k < 48; k++) {
      const a = (k / 48) * Math.PI * 2;
      ticks += `<path d="M${f(C + Math.cos(a) * 103)} ${f(C + Math.sin(a) * 103)} L${f(C + Math.cos(a) * (k % 4 ? 107 : 110))} ${f(C + Math.sin(a) * (k % 4 ? 107 : 110))}"/>`;
    }

    // Energy conduits between neighbouring stones.
    let conduits = '';
    for (let i = 0; i < 6; i++) {
      const [x1, y1] = at(i, R);
      const [x2, y2] = at((i + 1) % 6, R);
      const [mx, my] = at(i + 0.5, R * 0.8);
      conduits += `<path class="rl-conduit" style="--i:${i};--c:${STONES[i]}" d="M${f(x1)} ${f(y1)} Q${f(mx)} ${f(my)} ${f(x2)} ${f(y2)}" pathLength="100"/>`;
    }

    const gemGrads = STONES.map((c, i) => `
      <radialGradient id="rlGem${i}" cx="40%" cy="35%" r="70%">
        <stop offset="0" stop-color="#ffffff"/>
        <stop offset=".3" stop-color="${c}"/>
        <stop offset="1" stop-color="#000" stop-opacity=".85"/>
      </radialGradient>
      <radialGradient id="rlGlow${i}">
        <stop offset="0" stop-color="${c}" stop-opacity=".75"/>
        <stop offset="1" stop-color="${c}" stop-opacity="0"/>
      </radialGradient>`).join('');

    return `
      <svg class="relic" viewBox="0 0 300 300" focusable="false">
        <defs>
          <linearGradient id="rlGold" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fff3c4"/>
            <stop offset=".28" stop-color="#f0c862"/>
            <stop offset=".58" stop-color="#b17b23"/>
            <stop offset=".82" stop-color="#6a470f"/>
            <stop offset="1" stop-color="#c99a3e"/>
          </linearGradient>
          <radialGradient id="rlPlate" cx="42%" cy="36%" r="72%">
            <stop offset="0" stop-color="#6b4a14"/>
            <stop offset=".55" stop-color="#2e1e06"/>
            <stop offset="1" stop-color="#120b02"/>
          </radialGradient>
          <radialGradient id="rlAura">
            <stop offset="0" stop-color="#ffd98a" stop-opacity=".5"/>
            <stop offset=".55" stop-color="#b76aff" stop-opacity=".14"/>
            <stop offset="1" stop-color="#b76aff" stop-opacity="0"/>
          </radialGradient>
          <linearGradient id="rlSheen" x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" stop-color="#fff" stop-opacity="0"/>
            <stop offset=".46" stop-color="#fff" stop-opacity="0"/>
            <stop offset=".5" stop-color="#fff" stop-opacity=".35"/>
            <stop offset=".54" stop-color="#fff" stop-opacity="0"/>
            <stop offset="1" stop-color="#fff" stop-opacity="0"/>
          </linearGradient>
          <clipPath id="rlClip"><circle cx="${C}" cy="${C}" r="112"/></clipPath>
          ${gemGrads}
        </defs>

        <circle class="rl-aura" cx="${C}" cy="${C}" r="150" fill="url(#rlAura)"/>
        <g class="rl-rays" fill="url(#rlGold)" stroke="#3a2606" stroke-width=".6">${rays}</g>

        <circle cx="${C + 4}" cy="${C + 6}" r="114" fill="#000" opacity=".5"/>
        <circle cx="${C}" cy="${C}" r="114" fill="url(#rlGold)" stroke="#2c1a02" stroke-width="1.6"/>
        <g stroke="#4a300a" stroke-width="1.2" opacity=".75">${ticks}</g>
        <circle cx="${C}" cy="${C}" r="100" fill="url(#rlPlate)" stroke="#2c1a02" stroke-width="1.4"/>
        <circle cx="${C}" cy="${C}" r="96" fill="none" stroke="#f6dc94" stroke-width=".8" opacity=".45"/>
        <circle cx="${C}" cy="${C}" r="44" fill="none" stroke="#c99a3e" stroke-width="1" opacity=".55"/>
        <circle cx="${C}" cy="${C}" r="40" fill="none" stroke="#c99a3e" stroke-width=".6" stroke-dasharray="2 4" opacity=".55"/>

        <g class="rl-conduits" fill="none" stroke-linecap="round">${conduits}</g>

        <g class="rl-core">
          <circle class="rl-core-glow" cx="${C}" cy="${C}" r="34" fill="url(#rlAura)"/>
          <path class="rl-infinity" d="M150 150c-6-8.1-12-12-18-12a12 12 0 0 0 0 24c6 0 12-3.9 18-12zm0 0c6 8.1 12 12 18 12a12 12 0 0 0 0-24c-6 0-12 3.9-18 12z"
            fill="none" stroke="url(#rlGold)" stroke-width="3.6" stroke-linecap="round"/>
        </g>

        ${STONES.map((c, i) => stone(i, c)).join('')}

        <g clip-path="url(#rlClip)">
          <rect class="rl-sheen" x="-150" y="0" width="600" height="300" fill="url(#rlSheen)" transform="rotate(-30 150 150)"/>
        </g>
      </svg>`;
  }


  function init() {
    const root = document.getElementById('finaleArt');

    if (!root) return;

    root.innerHTML = art();

    const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;

    // Wake once, the first time the relic is mostly in view.
    if (reduce || !('IntersectionObserver' in window)) {
      root.classList.add('is-awake');
      return;
    }

    const io = new IntersectionObserver(entries => {
      entries.forEach(entry => {
        if (entry.isIntersecting && entry.intersectionRatio >= 0.4) {
          root.classList.add('is-awake');
          io.disconnect();
        }
      });
    }, { threshold: [0, 0.4, 0.8] });

    io.observe(root);
  }


  return { init };

})();
