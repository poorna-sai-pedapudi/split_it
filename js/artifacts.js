
// ============================================================
// SPLITFINITY — ARTIFACTS
// Small, original SVG illustrations that dress each scene:
//   city        — mystic amulet · sentinel visor
//   vibranium   — ceremonial mask · lattice shield
//   ruined world — ancient helm · explorer helmet
//   forge world — forged axe · carved totem
// Plus the forge hammer used in the navigation. All designs
// are original; none reproduces an existing character.
//
// Every illustration takes an id prefix so the same artwork
// can appear more than once on the page without clashing.
// Purely decorative: no names or labels are rendered.
// ============================================================

'use strict';

const Artifacts = (() => {

  let uid = 0;

  // Seeded random numbers: the same bark and webs every load.
  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const f = v => +v.toFixed(1);

  const svg = (cls, view, body) =>
    `<svg class="art ${cls}" viewBox="${view}" aria-hidden="true" focusable="false">${body}</svg>`;

  const stops = list => list
    .map(([o, c, a]) => `<stop offset="${o}" stop-color="${c}"${a === undefined ? '' : ` stop-opacity="${a}"`}/>`)
    .join('');

  const lin = (id, list, x2 = 1, y2 = 1, x1 = 0, y1 = 0) =>
    `<linearGradient id="${id}" x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}">${stops(list)}</linearGradient>`;

  const rad = (id, list, cx = '50%', cy = '50%', r = '50%', fx, fy) =>
    `<radialGradient id="${id}" cx="${cx}" cy="${cy}" r="${r}"${fx ? ` fx="${fx}" fy="${fy}"` : ''}>${stops(list)}</radialGradient>`;

  const GOLD = [[0, '#fff3c4'], [0.28, '#f0c862'], [0.58, '#b17b23'], [0.82, '#6a470f'], [1, '#c99a3e']];
  const STEEL = [[0, '#f4f8fc'], [0.24, '#b9c6d3'], [0.52, '#5f6d7c'], [0.78, '#2b333d'], [1, '#8a99a8']];

  // Midpoint displacement for small lightning bolts.
  function jag(r, a, b, rough, passes = 4) {
    let pts = [a, b];
    let d = rough;

    for (let pass = 0; pass < passes; pass++) {
      const next = [pts[0]];

      for (let k = 0; k < pts.length - 1; k++) {
        const [x1, y1] = pts[k];
        const [x2, y2] = pts[k + 1];
        const len = Math.hypot(x2 - x1, y2 - y1) || 1;
        const off = (r() - 0.5) * 2 * d;

        next.push([
          (x1 + x2) / 2 + (-(y2 - y1) / len) * off,
          (y1 + y2) / 2 + ((x2 - x1) / len) * off
        ], pts[k + 1]);
      }

      pts = next;
      d *= 0.55;
    }

    return 'M' + pts.map(([x, y]) => `${f(x)} ${f(y)}`).join(' L');
  }


  // ── Mystic amulet (city, left) ──────────────────────────────
  // A gold sigil with a faceted green stone and slowly turning
  // rings of light.
  function amulet(p) {
    let ticks = '';

    for (let i = 0; i < 24; i++) {
      const a = (i / 24) * Math.PI * 2;
      const r1 = i % 2 ? 49 : 47;
      ticks += `<path d="M${f(100 + Math.cos(a) * r1)} ${f(100 + Math.sin(a) * r1)} L${f(100 + Math.cos(a) * 55)} ${f(100 + Math.sin(a) * 55)}"/>`;
    }

    let runes = '';

    for (let i = 0; i < 16; i++) {
      const a = (i / 16) * Math.PI * 2;
      const x = 100 + Math.cos(a) * 86;
      const y = 100 + Math.sin(a) * 86;
      runes += `<path d="M${f(x - 3)} ${f(y - 3)} L${f(x + 3)} ${f(y)} L${f(x - 2)} ${f(y + 3)}" transform="rotate(${f(a * 180 / Math.PI + 90)} ${f(x)} ${f(y)})"/>`;
    }

    const ring = (r, rot, n) => Array.from({ length: n }, (_, i) => {
      const a = (i / n) * Math.PI * 2 + rot;
      return `${f(100 + Math.cos(a) * r)},${f(100 + Math.sin(a) * r)}`;
    });

    const octagram = pts => [0, 3, 6, 1, 4, 7, 2, 5].map(i => pts[i]).join(' ');

    // Eight-sided faceted stone.
    const gem = ring(19, Math.PI / 8, 8);
    const table = ring(9, Math.PI / 8, 8);
    let facets = '';
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      const shade = Math.cos((i / 8) * Math.PI * 2 + 2.4);
      facets += `<polygon points="${gem[i]} ${gem[j]} ${table[j]} ${table[i]}" fill="${shade > 0 ? '#ffffff' : '#000000'}" fill-opacity="${f(Math.abs(shade) * 0.28)}"/>`;
    }

    const prong = a => {
      const x = 100 + Math.cos(a) * 24;
      const y = 100 + Math.sin(a) * 24;
      return `<path d="M${f(x)} ${f(y)} L${f(100 + Math.cos(a - 0.22) * 15)} ${f(100 + Math.sin(a - 0.22) * 15)} L${f(100 + Math.cos(a + 0.22) * 15)} ${f(100 + Math.sin(a + 0.22) * 15)} Z" fill="url(#${p}g)" stroke="#3a2606" stroke-width=".6"/>`;
    };

    return svg('art-amulet', '0 0 200 200', `
      <defs>
        ${lin(`${p}g`, GOLD)}
        ${rad(`${p}gd`, [[0, '#f6d57a'], [0.6, '#9c6a1c'], [1, '#4a300a']], '40%', '35%', '70%')}
        ${rad(`${p}orb`, [[0, '#eaffef'], [0.35, '#5ff09a'], [0.75, '#139048'], [1, '#063b1d']], '40%', '36%', '65%')}
        ${rad(`${p}glow`, [[0, '#41e58a', 0.5], [0.5, '#41e58a', 0.12], [1, '#41e58a', 0]])}
      </defs>
      <circle class="ag-glow" cx="100" cy="100" r="98" fill="url(#${p}glow)"/>
      <g class="ag-ring ag-ring--a" fill="none" stroke="#6dffa6" stroke-linecap="round">
        <circle cx="100" cy="100" r="92" stroke-width="1" stroke-dasharray="1.5 5" opacity=".7"/>
        <circle cx="100" cy="100" r="80" stroke-width=".8" opacity=".45"/>
        <g stroke-width="1.1" opacity=".75">${runes}</g>
      </g>
      <g class="ag-ring ag-ring--b" fill="none" stroke="#6dffa6" stroke-width=".9" opacity=".5">
        <polygon points="${octagram(ring(74, 0, 8))}"/>
      </g>
      <circle cx="100" cy="36" r="6" fill="none" stroke="url(#${p}g)" stroke-width="2.4"/>
      <circle cx="100" cy="100" r="58" fill="url(#${p}g)" stroke="#3a2606" stroke-width="1.4"/>
      <g stroke="#4a300a" stroke-width="1.2" opacity=".7">${ticks}</g>
      <circle cx="100" cy="100" r="44" fill="url(#${p}gd)" stroke="#3a2606" stroke-width="1.2"/>
      <g fill="none" stroke="#f6dc94" stroke-width="1.2" opacity=".75" stroke-linecap="round">
        <path d="M70 76 C80 70 86 78 80 84 C76 88 70 84 74 80"/>
        <path d="M130 76 C120 70 114 78 120 84 C124 88 130 84 126 80"/>
        <path d="M70 124 C80 130 86 122 80 116 C76 112 70 116 74 120"/>
        <path d="M130 124 C120 130 114 122 120 116 C124 112 130 116 126 120"/>
      </g>
      ${[0, 1, 2, 3].map(i => prong(-Math.PI / 2 + i * Math.PI / 2)).join('')}
      <polygon class="ag-orb" points="${gem.join(' ')}" fill="url(#${p}orb)" stroke="#0b3d1e" stroke-width="1"/>
      ${facets}
      <polygon points="${table.join(' ')}" fill="#bfffd6" fill-opacity=".25"/>
      <ellipse cx="94" cy="93" rx="4.6" ry="2.6" fill="#ffffff" opacity=".75" transform="rotate(-30 94 93)"/>
      <ellipse cx="80" cy="70" rx="16" ry="6" fill="#ffffff" opacity=".22" transform="rotate(-28 80 70)"/>
    `);
  }


  // ── Sentinel visor (city, right) ────────────────────────────
  // A graphite tech helmet with one wrap-around light band.
  function visor(p) {
    const shell = 'M100 16 C146 16 170 50 170 98 C170 146 154 186 128 210 C118 220 82 220 72 210 C46 186 30 146 30 98 C30 50 54 16 100 16 Z';
    const band = 'M34 96 C60 84 140 84 166 96 L163 112 C140 102 60 102 37 112 Z';

    let grille = '';
    for (let i = 0; i < 6; i++) grille += `<path d="M${76 + i * 1.5} ${160 + i * 7} L${124 - i * 1.5} ${160 + i * 7}"/>`;

    return svg('art-visor', '0 0 200 236', `
      <defs>
        ${rad(`${p}shell`, [[0, '#a9b4c2'], [0.3, '#56616f'], [0.72, '#1e242c'], [1, '#090b0e']], '40%', '26%', '80%')}
        ${lin(`${p}band`, [[0, '#1a6f9a'], [0.5, '#bff0ff'], [1, '#1a6f9a']], 1, 0)}
        ${rad(`${p}glow`, [[0, '#7fe3ff', 0.55], [1, '#7fe3ff', 0]])}
        ${lin(`${p}jaw`, [[0, '#3a434f'], [1, '#12161b']], 0, 1)}
        ${rad(`${p}sheen`, [[0, '#ffffff', 0.4], [1, '#ffffff', 0]])}
        <clipPath id="${p}clip"><path d="${shell}"/></clipPath>
        <clipPath id="${p}bandClip"><path d="${band}"/></clipPath>
      </defs>
      <path d="${shell}" fill="url(#${p}shell)" stroke="#05070a" stroke-width="1.4"/>
      <g clip-path="url(#${p}clip)">
        <ellipse cx="82" cy="36" rx="44" ry="15" fill="url(#${p}sheen)" transform="rotate(-12 82 36)"/>
        <path d="M100 16 L100 86" stroke="#c9d3df" stroke-width="1.4" opacity=".55"/>
        <path d="M102 16 L102 86" stroke="#000" stroke-width="1" opacity=".4"/>
        <path d="M44 60 C70 48 130 48 156 60" fill="none" stroke="#000" stroke-width="1.2" opacity=".35"/>
      </g>
      <ellipse class="vz-glow" cx="100" cy="100" rx="86" ry="26" fill="url(#${p}glow)"/>
      <path d="${band}" fill="url(#${p}band)" stroke="#0b2a3a" stroke-width="1"/>
      <g clip-path="url(#${p}bandClip)">
        <rect class="vz-scan" x="20" y="80" width="18" height="40" fill="#ffffff" opacity=".55"/>
      </g>
      <path d="M58 138 C76 148 124 148 142 138 L132 196 C120 210 80 210 68 196 Z" fill="url(#${p}jaw)" stroke="#05070a" stroke-width="1.2"/>
      <g stroke="#7fe3ff" stroke-width="1.1" opacity=".45" stroke-linecap="round">${grille}</g>
      <circle cx="40" cy="128" r="6" fill="#1b2128" stroke="#7d8a98" stroke-width="1"/>
      <circle cx="160" cy="128" r="6" fill="#1b2128" stroke="#7d8a98" stroke-width="1"/>
      <circle cx="40" cy="128" r="1.8" fill="#7fe3ff"/>
      <circle cx="160" cy="128" r="1.8" fill="#7fe3ff"/>
    `);
  }


  // ── Ceremonial mask (vibranium city, left) ──────────────────
  // An elongated carved mask: dark metal, silver inlay, violet
  // energy in the grooves.
  function ceremonialMask(p) {
    const face = 'M100 14 C134 14 152 50 152 102 C152 160 132 204 100 228 C68 204 48 160 48 102 C48 50 66 14 100 14 Z';

    let crown = '';
    for (let i = 0; i < 7; i++) {
      const x = 64 + i * 12;
      crown += `<path d="M${x} 44 L${x + 6} 30 L${x + 12} 44 Z"/>`;
    }

    let band = '';
    for (let i = 0; i < 8; i++) {
      const x = 56 + i * 11;
      band += `<path d="M${x} 150 L${x + 5.5} 140 L${x + 11} 150"/>`;
    }

    return svg('art-mask', '0 0 200 240', `
      <defs>
        ${rad(`${p}metal`, [[0, '#5b5870'], [0.35, '#28263a'], [0.75, '#100f19'], [1, '#050409']], '40%', '28%', '80%')}
        ${lin(`${p}silver`, [[0, '#ffffff'], [0.5, '#bcc0d0'], [1, '#6c7186']])}
        ${rad(`${p}aura`, [[0, '#b76aff', 0.42], [0.6, '#7b3cff', 0.1], [1, '#7b3cff', 0]])}
        ${rad(`${p}slit`, [[0, '#f3e6ff'], [0.5, '#c38cff'], [1, '#5a1fb0']])}
        ${rad(`${p}sheen`, [[0, '#ffffff', 0.3], [1, '#ffffff', 0]])}
        <clipPath id="${p}clip"><path d="${face}"/></clipPath>
      </defs>
      <ellipse class="pm-aura" cx="100" cy="120" rx="96" ry="112" fill="url(#${p}aura)"/>
      <path d="${face}" fill="url(#${p}metal)" stroke="#000" stroke-width="1.4"/>
      <g clip-path="url(#${p}clip)">
        <path d="M100 14 L100 228 L160 228 L160 0 Z" fill="#000" opacity=".22"/>
        <ellipse cx="80" cy="46" rx="30" ry="14" fill="url(#${p}sheen)" transform="rotate(-18 80 46)"/>
      </g>
      <g fill="url(#${p}silver)" opacity=".85">${crown}</g>
      <g fill="none" stroke="url(#${p}silver)" stroke-width="1.3" stroke-linejoin="round" stroke-linecap="round">
        <path d="M60 56 L140 56"/>
        <path d="M100 58 L100 128"/>
        <path d="M70 84 L60 96 L70 108 M130 84 L140 96 L130 108"/>
        ${band}
        <path d="M76 176 L100 196 L124 176"/>
        <path d="M84 190 L100 206 L116 190" opacity=".7"/>
      </g>
      <g class="pm-energy" fill="none" stroke="#c99cff" stroke-width="1.2" stroke-linecap="round">
        <path d="M60 56 L140 56"/>
        ${band}
        <path d="M76 176 L100 196 L124 176"/>
      </g>
      <path class="pm-eye" d="M66 96 C74 90 86 90 92 96 C86 100 74 100 66 96 Z" fill="url(#${p}slit)"/>
      <path class="pm-eye" d="M134 96 C126 90 114 90 108 96 C114 100 126 100 134 96 Z" fill="url(#${p}slit)"/>
      <rect x="88" y="160" width="24" height="5" rx="2" fill="#050409" stroke="#8c92a4" stroke-width=".7"/>
    `);
  }


  // ── Vibranium shield (vibranium city, right) ────────────────
  // A round shield: silver rim, engraved triangular lattice and
  // a glowing violet boss.
  function latticeShield(p) {
    const C = 100;
    let lattice = '';

    for (let ring = 0; ring < 3; ring++) {
      const r1 = 40 + ring * 15;
      const r2 = r1 + 15;
      const n = 12 + ring * 6;

      for (let i = 0; i < n; i++) {
        const a1 = (i / n) * Math.PI * 2 + ring * 0.12;
        const a2 = ((i + 1) / n) * Math.PI * 2 + ring * 0.12;
        const am = (a1 + a2) / 2;
        lattice += `<path d="M${f(C + Math.cos(a1) * r1)} ${f(C + Math.sin(a1) * r1)} L${f(C + Math.cos(am) * r2)} ${f(C + Math.sin(am) * r2)} L${f(C + Math.cos(a2) * r1)} ${f(C + Math.sin(a2) * r1)}"/>`;
      }
    }

    let spokes = '';
    for (let i = 0; i < 4; i++) {
      const a = Math.PI / 4 + i * Math.PI / 2;
      spokes += `<path d="M${f(C + Math.cos(a) * 22)} ${f(C + Math.sin(a) * 22)} L${f(C + Math.cos(a) * 86)} ${f(C + Math.sin(a) * 86)}"/>`;
    }

    return svg('art-latshield', '0 0 200 200', `
      <defs>
        ${rad(`${p}face`, [[0, '#5a5478'], [0.45, '#2a2440'], [1, '#0d0b17']], '38%', '32%', '78%')}
        ${lin(`${p}rim`, [[0, '#ffffff'], [0.35, '#b8bdd0'], [0.7, '#4a4e62'], [1, '#9aa0b8']])}
        ${rad(`${p}boss`, [[0, '#f4e8ff'], [0.35, '#c38cff'], [0.75, '#6a2cc0'], [1, '#2a0d55']], '40%', '36%', '65%')}
        ${rad(`${p}glow`, [[0, '#b76aff', 0.55], [1, '#b76aff', 0]])}
        ${lin(`${p}sweep`, [[0, '#ffffff', 0], [0.45, '#ffffff', 0], [0.5, '#ffffff', 0.32], [0.55, '#ffffff', 0], [1, '#ffffff', 0]])}
        <clipPath id="${p}clip"><circle cx="100" cy="100" r="90"/></clipPath>
      </defs>
      <ellipse cx="104" cy="108" rx="92" ry="90" fill="#000" opacity=".45"/>
      <circle cx="100" cy="100" r="94" fill="url(#${p}rim)" stroke="#11101a" stroke-width="1.2"/>
      <circle cx="100" cy="100" r="86" fill="url(#${p}face)" stroke="#0b0a12" stroke-width="1.2"/>
      <g fill="none" stroke="#c9c2e8" stroke-width=".9" opacity=".55" stroke-linejoin="round">${lattice}</g>
      <g class="ls-energy" fill="none" stroke="#c99cff" stroke-width="1.1" opacity=".7">${spokes}</g>
      <g fill="none" stroke="url(#${p}rim)" stroke-width="3">${spokes}</g>
      <circle class="ls-glow" cx="100" cy="100" r="34" fill="url(#${p}glow)"/>
      <circle cx="100" cy="100" r="20" fill="url(#${p}rim)" stroke="#0b0a12" stroke-width="1"/>
      <circle cx="100" cy="100" r="15" fill="url(#${p}boss)"/>
      <ellipse cx="95" cy="94" rx="4" ry="2.4" fill="#fff" opacity=".8" transform="rotate(-30 95 94)"/>
      <g clip-path="url(#${p}clip)">
        <rect class="sh-sweep" x="-100" y="0" width="400" height="200" fill="url(#${p}sweep)" transform="rotate(-30 100 100)"/>
      </g>
    `);
  }


  // ── Ancient helm (ruined world, left) ───────────────────────
  // Weathered bronze with a crest; the eye slots glow from
  // inside like embers.
  function ancientHelm(p) {
    const helm = 'M100 34 C140 34 160 64 162 104 L164 152 C164 178 150 202 130 214 L118 220 L118 170 C118 160 112 154 104 154 L96 154 C88 154 82 160 82 170 L82 220 L70 214 C50 202 36 178 36 152 L38 104 C40 64 60 34 100 34 Z';
    const slot = 'M48 108 C64 100 86 102 95 110 L95 122 C84 118 66 120 50 126 Z';

    let plume = '';
    const r = rng(23);
    for (let i = 0; i < 26; i++) {
      const t = i / 25;
      const x = 52 + t * 110;
      const y = 40 - Math.sin(t * Math.PI) * 34;
      plume += `<path d="M${f(x)} ${f(y + 6)} L${f(x + (r() - 0.5) * 6)} ${f(y - 10 - r() * 8)}"/>`;
    }

    return svg('art-helm', '0 0 200 236', `
      <defs>
        ${lin(`${p}bronze`, [[0, '#ffe0a8'], [0.25, '#d79a48'], [0.55, '#8a5420'], [0.85, '#3f220a'], [1, '#6a3f16']])}
        ${rad(`${p}inner`, [[0, '#ffb26b', 0.95], [0.5, '#c2451a', 0.7], [1, '#2a0904', 1]])}
        ${lin(`${p}crest`, [[0, '#7a1a20'], [1, '#2a0508']], 0, 1)}
        ${rad(`${p}sheen`, [[0, '#fff2d6', 0.45], [1, '#fff2d6', 0]])}
        <clipPath id="${p}clip"><path d="${helm}"/></clipPath>
      </defs>
      <path d="M52 46 C80 4 130 4 162 40" fill="none" stroke="url(#${p}crest)" stroke-width="18" stroke-linecap="round"/>
      <g stroke="#a3343a" stroke-width="1.2" opacity=".7" stroke-linecap="round">${plume}</g>
      <path d="${helm}" fill="url(#${p}bronze)" stroke="#2a1405" stroke-width="1.6" stroke-linejoin="round"/>
      <g clip-path="url(#${p}clip)">
        <ellipse cx="78" cy="56" rx="34" ry="14" fill="url(#${p}sheen)" transform="rotate(-20 78 56)"/>
        <path d="M100 34 L100 154 L170 154 L170 0 Z" fill="#000" opacity=".18"/>
        <circle cx="58" cy="170" r="9" fill="#4f8f7a" opacity=".35"/>
        <circle cx="142" cy="92" r="6" fill="#4f8f7a" opacity=".3"/>
        <circle cx="70" cy="76" r="4" fill="#4f8f7a" opacity=".3"/>
        <path d="M44 140 L82 146 M156 140 L118 146" stroke="#2a1405" stroke-width="1.4" opacity=".6"/>
      </g>
      <path class="hm-glow" d="${slot}" fill="url(#${p}inner)"/>
      <path class="hm-glow" d="${slot}" fill="url(#${p}inner)" transform="translate(200 0) scale(-1 1)"/>
      <path d="M96 110 L104 110 L104 150 L96 150 Z" fill="url(#${p}bronze)" stroke="#2a1405" stroke-width="1"/>
      <path d="M82 170 C82 160 88 154 96 154 L104 154 C112 154 118 160 118 170 L118 220 L82 220 Z" fill="url(#${p}inner)" opacity=".75"/>
      <path d="M44 96 C70 86 130 86 156 96" fill="none" stroke="#ffe6b8" stroke-width="1" opacity=".5"/>
    `);
  }


  // ── Explorer helmet (ruined world, right) ───────────────────
  // A glass dome reflecting the dying sky, on a silver collar.
  function explorerHelmet(p) {
    let stars = '';
    const r = rng(77);
    for (let i = 0; i < 14; i++) stars += `<circle cx="${f(52 + r() * 96)}" cy="${f(56 + r() * 60)}" r="${f(0.4 + r() * 0.8)}"/>`;

    return svg('art-dome', '0 0 200 236', `
      <defs>
        ${rad(`${p}glass`, [[0, '#2a2850'], [0.6, '#100e24'], [1, '#05040c']], '45%', '40%', '65%')}
        ${lin(`${p}collar`, [[0, '#f4f7fb'], [0.35, '#a9b2bf'], [0.7, '#4a525e'], [1, '#c2cad6']], 0, 1)}
        ${lin(`${p}horizon`, [[0, '#ff8a4c', 0], [0.5, '#ff8a4c', 0.75], [1, '#ff8a4c', 0]], 1, 0)}
        ${rad(`${p}rim`, [[0.78, '#9d8cff', 0], [1, '#9d8cff', 0.55]])}
        <clipPath id="${p}clip"><circle cx="100" cy="100" r="78"/></clipPath>
      </defs>
      <circle cx="100" cy="100" r="82" fill="#0b0c12" stroke="url(#${p}collar)" stroke-width="5"/>
      <circle cx="100" cy="100" r="78" fill="url(#${p}glass)"/>
      <g clip-path="url(#${p}clip)">
        <g fill="#ffffff" opacity=".7">${stars}</g>
        <path class="dm-horizon" d="M24 128 C60 108 140 108 176 128" fill="none" stroke="url(#${p}horizon)" stroke-width="6"/>
        <circle cx="132" cy="70" r="11" fill="#ffb070" opacity=".55"/>
        <path d="M46 70 C56 44 82 30 108 28" fill="none" stroke="#ffffff" stroke-width="5" opacity=".35" stroke-linecap="round"/>
        <path d="M56 80 C62 62 76 52 92 48" fill="none" stroke="#ffffff" stroke-width="2" opacity=".5" stroke-linecap="round"/>
        <circle cx="100" cy="100" r="78" fill="url(#${p}rim)"/>
      </g>
      <path d="M30 168 C52 186 148 186 170 168 L176 196 C150 218 50 218 24 196 Z" fill="url(#${p}collar)" stroke="#20252c" stroke-width="1.4"/>
      <path d="M36 180 C60 196 140 196 164 180" fill="none" stroke="#20252c" stroke-width="1.4" opacity=".7"/>
      <circle class="dm-led" cx="66" cy="196" r="3" fill="#ff8a4c"/>
      <circle class="dm-led" cx="134" cy="196" r="3" fill="#7fe3ff" style="--i:1"/>
      <rect x="92" y="192" width="16" height="8" rx="2" fill="#20252c"/>
    `);
  }


  // ── Forged axe (forge world, left) ──────────────────────────
  // A bearded war axe with runes and crackling lightning.
  function axe(p) {
    const r = rng(7);
    const bolts = [
      jag(r, [60, 40], [18, 12], 11),
      jag(r, [50, 140], [14, 170], 10),
      jag(r, [128, 70], [182, 46], 10)
    ];

    let grip = '';
    for (let k = 0; k < 7; k++) {
      const y = 150 + k * 7.5;
      grip += `<path d="M93 ${y + 5} L107 ${y} L107 ${y + 5} L93 ${y + 10} Z" fill="url(#${p}leather)"/>`;
    }

    return svg('art-axe', '0 0 200 240', `
      <defs>
        ${lin(`${p}steel`, STEEL)}
        ${lin(`${p}dark`, [[0, '#2a323c'], [0.35, '#7d8a98'], [0.6, '#3a444f'], [1, '#161b21']], 1, 0)}
        ${lin(`${p}edge`, [[0, '#ffffff'], [0.5, '#d8ecff'], [1, '#7fa6c8']])}
        ${lin(`${p}wood`, [[0, '#26150a'], [0.25, '#5c361b'], [0.45, '#8c5a30'], [0.68, '#62391a'], [1, '#2a170b']], 1, 0)}
        ${lin(`${p}leather`, [[0, '#170f0a'], [0.5, '#47301f'], [1, '#140d08']], 1, 0)}
        ${rad(`${p}aura`, [[0, '#cfe9ff', 0.5], [0.45, '#5f9dff', 0.15], [1, '#3a6cff', 0]])}
      </defs>
      <g transform="rotate(18 100 120)">
        <circle class="ax-aura" cx="80" cy="80" r="80" fill="url(#${p}aura)"/>
        <path d="M93 70 L107 70 L108 214 L92 214 Z" fill="url(#${p}wood)" stroke="#140a04" stroke-width="1"/>
        <path d="M97 72 C98 140 96 180 97 212 M102 72 C101 150 103 180 102 212" stroke="#2a170b" stroke-width=".8" fill="none" opacity=".55"/>
        ${grip}
        <path d="M90 212 L110 212 L112 222 L100 230 L88 222 Z" fill="url(#${p}steel)" stroke="#0a0e13" stroke-width="1"/>
        <path d="M92 38 C78 36 62 30 46 18 Q22 64 40 128 C52 112 66 98 78 86 C84 80 88 76 92 74 Z" fill="url(#${p}steel)" stroke="#0a0e13" stroke-width="1.4" stroke-linejoin="round"/>
        <path d="M92 58 C74 66 56 84 44 120 C54 108 68 96 80 84 C86 78 90 76 92 74 Z" fill="#141a21" opacity=".5"/>
        <path d="M46 18 Q22 64 40 128 L47 118 Q32 66 52 28 Z" fill="url(#${p}edge)" opacity=".92"/>
        <path d="M92 50 C72 48 58 42 48 34" fill="none" stroke="#eef5fb" stroke-width="1.1" opacity=".5"/>
        <path class="ax-runes" d="M76 48 l-6 5 l5 4 l-6 5 M64 74 l-4 8 l6 2" fill="none" stroke="#9fd6ff" stroke-width="1.3" stroke-linecap="round"/>
        <path d="M90 30 L110 30 L114 38 L114 76 L110 84 L90 84 L86 76 L86 38 Z" fill="url(#${p}dark)" stroke="#0a0e13" stroke-width="1.2"/>
        <path d="M110 40 L120 42 L120 66 L110 68 Z" fill="url(#${p}dark)" stroke="#0a0e13" stroke-width="1"/>
        <rect x="86" y="44" width="28" height="3.4" fill="#0f1419"/>
        <rect x="86" y="68" width="28" height="3.4" fill="#0f1419"/>
        <circle class="ax-core" cx="100" cy="57" r="3" fill="#cfe8ff"/>
      </g>
      <g class="ax-bolts" fill="none" stroke-linecap="round" stroke-linejoin="round">
        ${bolts.map((d, i) => `
          <g class="ax-bolt" style="--i:${i}">
            <path d="${d}" stroke="#5f9dff" stroke-width="5" opacity=".18"/>
            <path d="${d}" stroke="#bfe2ff" stroke-width="1.8" opacity=".7"/>
            <path d="${d}" stroke="#ffffff" stroke-width=".8"/>
          </g>`).join('')}
      </g>
    `);
  }


  // ── Carved totem (forge world, right) ───────────────────────
  // A wooden guardian carving with amber eyes and fresh leaves.
  function totem(p) {
    const r = rng(41);
    const body = 'M64 34 L136 34 C150 34 158 44 158 58 L158 192 C158 210 144 222 126 222 L74 222 C56 222 42 210 42 192 L42 58 C42 44 50 34 64 34 Z';

    let bark = '';
    let barkLight = '';

    for (let x = 40; x <= 160; x += 6 + r() * 5) {
      let d = `M${f(x)} 30`;
      let cx = x;

      for (let y = 30; y <= 226; y += 14) {
        cx += (r() - 0.5) * 4;
        d += ` L${f(cx)} ${y}`;
      }

      const w = 0.8 + r() * 1.6;
      bark += `<path d="${d}" stroke-width="${f(w)}"/>`;
      barkLight += `<path d="${d}" transform="translate(${f(w * 0.9)} 0)"/>`;
    }

    const eye = flip => `
      <path d="M${flip ? 138 : 62} 104 L${flip ? 108 : 92} 96 L${flip ? 106 : 94} 112 L${flip ? 132 : 68} 114 Z" fill="#1a0c03"/>
      <path class="tt-eye" d="M${flip ? 130 : 70} 106 L${flip ? 112 : 88} 101 L${flip ? 111 : 89} 109 L${flip ? 127 : 73} 110 Z" fill="url(#${p}amber)"/>`;

    const leaf = (x, y, rot, s = 1) =>
      `<path class="tf-leaf" d="M0 0 C4 -6 12 -6 16 0 C12 6 4 6 0 0 Z" fill="url(#${p}leaf)" transform="translate(${x} ${y}) rotate(${rot}) scale(${s})"/>`;

    let teeth = '';
    for (let i = 0; i < 6; i++) teeth += `<rect x="${74 + i * 9}" y="172" width="6" height="14" rx="1" fill="url(#${p}woodLight)"/>`;

    return svg('art-totem', '0 0 200 236', `
      <defs>
        ${lin(`${p}wood`, [[0, '#2a170a'], [0.2, '#6e4524'], [0.45, '#a87a4a'], [0.7, '#6a4020'], [1, '#24130a']], 1, 0)}
        ${lin(`${p}woodLight`, [[0, '#c39566'], [1, '#6e4524']], 0, 1)}
        ${rad(`${p}amber`, [[0, '#fff1c2'], [0.4, '#ffb340'], [1, '#a8460a']])}
        ${lin(`${p}leaf`, [[0, '#a6e87a'], [1, '#3f8a2a']])}
        ${rad(`${p}warm`, [[0, '#ffb070', 0.3], [1, '#ffb070', 0]])}
        <clipPath id="${p}clip"><path d="${body}"/></clipPath>
      </defs>
      <path d="M78 36 C72 22 64 14 54 10 M100 34 C100 22 104 12 112 4 M122 36 C130 24 140 18 152 16" fill="none" stroke="#4a2b12" stroke-width="4" stroke-linecap="round"/>
      <g class="tf-leaves">${leaf(50, 10, -150, 0.9)}${leaf(110, 4, -70)}${leaf(150, 16, -20, 0.85)}${leaf(70, 18, -120, 0.7)}</g>
      <path d="${body}" fill="url(#${p}wood)"/>
      <g clip-path="url(#${p}clip)">
        <g fill="none" stroke="#2a160a" opacity=".7">${bark}</g>
        <g fill="none" stroke="#c9996a" stroke-width=".7" opacity=".25">${barkLight}</g>
        <path d="M42 72 L158 72 M42 146 L158 146" stroke="#1d0e04" stroke-width="3" opacity=".7"/>
        <path d="M42 75 L158 75 M42 149 L158 149" stroke="#c9996a" stroke-width="1" opacity=".35"/>
        <ellipse cx="74" cy="70" rx="46" ry="30" fill="url(#${p}warm)"/>
        <ellipse cx="56" cy="196" rx="9" ry="4" fill="#6fbf4a" opacity=".4"/>
        <ellipse cx="146" cy="120" rx="5" ry="3" fill="#6fbf4a" opacity=".35"/>
      </g>
      <path d="${body}" fill="none" stroke="#1d0e04" stroke-width="1.6"/>
      <path d="M52 52 L148 52 L140 60 L60 60 Z" fill="#3a200c" opacity=".7"/>
      <path d="M56 92 L96 84 L100 90 L104 84 L144 92" fill="none" stroke="#1d0e04" stroke-width="3" stroke-linejoin="round"/>
      ${eye(false)}${eye(true)}
      <path d="M92 112 L100 140 L108 112" fill="#5a3418" stroke="#1d0e04" stroke-width="1.4" stroke-linejoin="round"/>
      <rect x="68" y="166" width="64" height="26" rx="4" fill="#140902"/>
      ${teeth}
    `);
  }


  // ── Forge hammer icon for the navigation ────────────────────
  function hammer(p) {
    return svg('art-hammer', '0 0 24 24', `
      <defs>
        ${lin(`${p}s`, [[0, '#ffffff'], [0.4, '#b9c4d0'], [1, '#4c5664']], 0, 1)}
        ${lin(`${p}w`, [[0, '#3a2210'], [0.5, '#9a6a3a'], [1, '#3a2210']], 1, 0)}
      </defs>
      <path class="hm-bolt" d="M2.5 14 L5 16.5 L3.6 17.4 L6 20 M21.5 14 L19 16.5 L20.4 17.4 L18 20" fill="none" stroke="#bfe2ff" stroke-width=".9" stroke-linecap="round" stroke-linejoin="round"/>
      <path d="M10.8 9 L13.2 9 L13.6 22 L10.4 22 Z" fill="url(#${p}w)" stroke="#1d0e04" stroke-width=".4"/>
      <path d="M3 4.4 L9.6 3.6 L15 4.6 L21.4 6.6 L21.4 8.4 L15 10.4 L9.6 11.4 L3 10.6 Z" fill="url(#${p}s)" stroke="#11161c" stroke-width=".6" stroke-linejoin="round"/>
      <path d="M3 4.4 L4.6 4.2 L4.6 10.8 L3 10.6 Z" fill="#2c333d"/>
      <path d="M5 5 L14.6 5.2" stroke="#ffffff" stroke-width=".6" opacity=".7"/>
    `);
  }


  const BUILDERS = {
    amulet,
    visor,
    mask: ceremonialMask,
    shield: latticeShield,
    helm: ancientHelm,
    dome: explorerHelmet,
    axe,
    totem,
    hammer
  };


  function html(name) {
    const build = BUILDERS[name];
    return build ? build(`af${uid++}-`) : '';
  }


  // Fills every [data-artifact] placeholder under root.
  function mount(root = document) {
    root.querySelectorAll('[data-artifact]').forEach(el => {
      if (el.dataset.mounted) return;
      el.innerHTML = html(el.dataset.artifact);
      el.dataset.mounted = '1';
    });
  }


  return { html, mount, NAMES: Object.keys(BUILDERS) };

})();
