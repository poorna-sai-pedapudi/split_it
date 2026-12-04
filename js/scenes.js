
// ============================================================
// SPLITFINITY — ENVIRONMENTAL SCENES
// Four original SVG environments behind one continuous page:
// New York → Wakanda → Titan → Nidavellir.
//
// A requestAnimationFrame scroll controller crossfades the
// scenes (opacity) and adds gentle parallax (transform). It
// never moves or snaps the page; it only reads the scroll
// position. Scenes that are not showing are hidden and their
// animations paused.
// ============================================================

'use strict';

const Scenes = (() => {

  const ORDER = ['ny', 'wakanda', 'titan', 'nidavellir'];

  // Which navigation entry each chapter belongs to.
  const NAV = {
    ny: 'acquire',
    wakanda: 'divide',
    titan: 'balance',
    nidavellir: 'bifrost'
  };

  // All artwork shares one 1600 × 1000 canvas, anchored to the
  // bottom of the screen. Phones show the centre (x ≈ 570–1030),
  // so every scene keeps its focal point there.
  const VIEW = 'viewBox="0 0 1600 1000" preserveAspectRatio="xMidYMax slice"';


  // Small seeded random generator: the same skyline every load.
  function rng(seed) {
    return () => {
      seed = (seed + 0x6D2B79F5) | 0;
      let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
  }

  const n = v => Math.round(v);

  const layer = (cls, body) =>
    `<svg class="scene-layer ${cls}" ${VIEW} aria-hidden="true" focusable="false">${body}</svg>`;

  // A jagged horizon line, used for mountains and ruins.
  function ridge(r, base, amp, step, attrs) {
    let d = `M-20 1000 L-20 ${base}`;
    let y = base;

    for (let x = -20; x <= 1620; x += step) {
      y += (r() - 0.5) * amp;
      y = Math.max(base - amp, Math.min(base + amp * 0.5, y));
      d += ` L${x} ${n(y)}`;
    }

    return `<path d="${d} L1620 1000 Z" ${attrs}/>`;
  }


  // ── Chapter I · New York: a Stark-tech skyline ─────────────
  function newYork() {
    const r = rng(11);
    let far = '';
    let mid = '';

    for (let x = -20; x < 1620;) {
      const w = 26 + r() * 54;
      const top = 560 + r() * 170;

      far += `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(1000 - top)}"/>`;

      if (r() > 0.78) {
        far += `<rect x="${n(x + w / 2 - 1)}" y="${n(top - 40)}" width="2" height="40"/>`;
      }

      x += w + 3;
    }

    for (let x = -30; x < 1640;) {
      const w = 44 + r() * 90;
      let top = 470 + r() * 300;

      // Leave the centre clear for the tower.
      if (x > 800 && x < 1000) {
        x = 1004;
        continue;
      }

      if (x > 560 && x < 1040) top += 60;

      const h = 1000 - top;

      mid += `<rect x="${n(x)}" y="${n(top)}" width="${n(w)}" height="${n(h)}" fill="#060f1f"/>`;
      mid += `<rect x="${n(x + 4)}" y="${n(top + 10)}" width="${n(w - 8)}" height="${n(h)}" fill="url(#nyWindows)" opacity="${(0.35 + r() * 0.65).toFixed(2)}"/>`;

      if (r() > 0.6) {
        mid += `<rect x="${n(x + w * 0.2)}" y="${n(top - 22)}" width="${n(w * 0.6)}" height="22" fill="#060f1f"/>`;
      }

      x += w + 6 + r() * 10;
    }

    // An original tech tower: stepped crown, landing deck, light core.
    const tower = `
      <g class="ny-tower">
        <rect x="886" y="236" width="48" height="800" fill="#7fe3ff" opacity=".08" filter="url(#nySoft)"/>
        <path d="M858 1000 L858 360 L874 318 L946 318 L962 360 L962 1000 Z" fill="#050c19"/>
        <path d="M878 318 L890 236 L930 236 L942 318 Z" fill="#071325"/>
        <rect x="944" y="372" width="74" height="7" fill="#071325"/>
        <rect x="1010" y="366" width="8" height="5" fill="#7fe3ff" opacity=".9"/>
        <path d="M910 236 L910 150" stroke="#9fe9ff" stroke-width="2" opacity=".7"/>
        <circle cx="910" cy="148" r="3.5" fill="#d9f7ff" class="ny-beacon"/>
        <rect x="907" y="244" width="6" height="756" fill="url(#nyCore)" opacity=".38"/>
        <ellipse cx="910" cy="282" rx="66" ry="10" fill="none" stroke="#7fe3ff" stroke-width="1.5" opacity=".18"/>
        <rect x="874" y="420" width="72" height="580" fill="url(#nyWindows)" opacity=".7"/>
      </g>`;

    const hud = `
      <g class="ny-hud" fill="none" stroke="#7fe3ff">
        <circle cx="800" cy="300" r="230" stroke-width="1" stroke-dasharray="2 9" opacity=".22"/>
        <circle class="ny-hud-spin" cx="800" cy="300" r="190" stroke-width="1.5" stroke-dasharray="80 30 10 30" opacity=".16"/>
        <path d="M560 300 H640 M960 300 H1040 M800 60 V120 M800 480 V540" stroke-width="1" opacity=".25"/>
      </g>`;

    const defs = `
      <defs>
        <pattern id="nyWindows" width="14" height="18" patternUnits="userSpaceOnUse">
          <rect x="3" y="4" width="4" height="5" fill="#8fdcff" opacity=".55"/>
          <rect x="9" y="11" width="3" height="4" fill="#ffd28a" opacity=".35"/>
        </pattern>
        <linearGradient id="nyCore" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#e6fbff"/>
          <stop offset=".35" stop-color="#5fd3ff" stop-opacity=".8"/>
          <stop offset="1" stop-color="#1b6fa8" stop-opacity=".15"/>
        </linearGradient>
        <linearGradient id="nyHaze" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#0d3150" stop-opacity="0"/>
          <stop offset="1" stop-color="#0d3150" stop-opacity=".9"/>
        </linearGradient>
        <filter id="nySoft" x="-100%" y="-10%" width="300%" height="120%"><feGaussianBlur stdDeviation="12"/></filter>
      </defs>`;

    return [
      layer('layer-far', `${defs}${hud}<g fill="#0c2036" opacity=".9">${far}</g><rect y="620" width="1600" height="380" fill="url(#nyHaze)" opacity=".55"/>`),
      layer('layer-mid', `${mid}${tower}`),
      layer('layer-near', `<path d="M-20 1000 L-20 948 L380 948 L380 930 L620 930 L620 956 L1000 956 L1000 936 L1250 936 L1250 950 L1620 950 L1620 1000 Z" fill="#02060e"/>`)
    ].join('');
  }


  // ── Chapter II · Wakanda: vibranium city in the mountains ──
  function wakanda() {
    const r = rng(29);
    let towers = '';

    for (let x = -10; x < 1620;) {
      const w = 34 + r() * 46;
      let top = 600 + r() * 190;

      if (x > 620 && x < 980) {
        x = 984;
        continue;
      }

      const lip = top + w * 0.5;
      const glow = r() > 0.5 ? '#b76aff' : '#41e5c4';

      towers += `<path d="M${n(x)} 1000 L${n(x + w * 0.12)} ${n(lip)} Q${n(x + w / 2)} ${n(top - w * 0.3)} ${n(x + w * 0.88)} ${n(lip)} L${n(x + w)} 1000 Z" fill="#0c0820"/>`;
      towers += `<path d="M${n(x + w / 2)} ${n(lip)} V1000" stroke="${glow}" stroke-width="1.6" opacity=".55"/>`;

      if (r() > 0.45) {
        towers += `<ellipse cx="${n(x + w / 2)}" cy="${n(lip + 40 + r() * 60)}" rx="${n(w * 0.62)}" ry="5" fill="none" stroke="${glow}" stroke-width="1.2" opacity=".4"/>`;
      }

      x += w + 8 + r() * 26;
    }

    // The great central mound, banded with vibranium light.
    const citadel = `
      <g class="wk-citadel">
        <ellipse cx="800" cy="560" rx="150" ry="90" fill="#b76aff" opacity=".12" filter="url(#wkSoft)"/>
        <path d="M640 1000 L682 700 Q800 520 918 700 L960 1000 Z" fill="#0b0720"/>
        <path d="M690 690 Q800 560 910 690" fill="none" stroke="#c08bff" stroke-width="2.4" opacity=".8"/>
        <path d="M672 790 Q800 690 928 790" fill="none" stroke="#7a9bff" stroke-width="1.8" opacity=".55"/>
        <path d="M660 880 Q800 800 940 880" fill="none" stroke="#41e5c4" stroke-width="1.6" opacity=".45"/>
        <path d="M800 600 V1000" stroke="#d9c2ff" stroke-width="2" opacity=".5"/>
        <circle cx="800" cy="596" r="5" fill="#f1e6ff" class="wk-beacon"/>
        <path d="M708 1000 L742 720 M892 1000 L858 720" stroke="#c08bff" stroke-width="1" opacity=".35"/>
      </g>`;

    const craft = [0, 1, 2].map(i => `
      <g class="wk-craft" style="--i:${i}">
        <ellipse cx="0" cy="${470 + i * 70}" rx="10" ry="2.4" fill="#e7d7ff"/>
        <ellipse cx="-16" cy="${470 + i * 70}" rx="22" ry="1.2" fill="#b76aff" opacity=".6"/>
      </g>`).join('');

    const defs = `
      <defs>
        <filter id="wkSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="30"/></filter>
        <linearGradient id="wkMist" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2a6f73" stop-opacity="0"/>
          <stop offset="1" stop-color="#2a6f73" stop-opacity=".45"/>
        </linearGradient>
      </defs>`;

    return [
      layer('layer-far', `${defs}${ridge(r, 470, 150, 70, 'fill="#2a1e5e" opacity=".75"')}${ridge(r, 560, 110, 55, 'fill="#1c1446"')}<rect y="560" width="1600" height="440" fill="url(#wkMist)"/>`),
      layer('layer-mid', `${craft}${towers}${citadel}`),
      layer('layer-near', ridge(r, 935, 34, 26, 'fill="#05030c"'))
    ].join('');
  }


  // ── Chapter III · Titan: a ruined world under a dying sky ──
  function titan() {
    const r = rng(53);

    // Broken columns in front of the ancient ring.
    let columns = '';

    for (let x = 20; x < 1600;) {
      const w = 16 + r() * 22;
      const top = 640 + r() * 140;
      const slant = (r() - 0.5) * 30;

      columns += `<path d="M${n(x)} 1000 L${n(x)} ${n(top + slant)} L${n(x + w)} ${n(top - slant)} L${n(x + w)} 1000 Z"/>`;
      x += w + 30 + r() * 90;
    }

    // Floating debris, drifting slowly.
    let debris = '';

    for (let i = 0; i < 11; i++) {
      const cx = 80 + r() * 1440;
      const cy = 110 + r() * 470;
      const size = 6 + r() * 22;
      const sides = 5 + Math.floor(r() * 3);
      let d = '';

      for (let k = 0; k < sides; k++) {
        const a = (k / sides) * Math.PI * 2;
        const rad = size * (0.65 + r() * 0.5);
        d += `${k ? 'L' : 'M'}${n(cx + Math.cos(a) * rad)} ${n(cy + Math.sin(a) * rad)}`;
      }

      debris += `<g class="ti-debris" style="--i:${i}"><path d="${d}Z" fill="#2a0e1e"/><path d="${d}Z" fill="none" stroke="#ff9a5a" stroke-width="1" opacity=".35"/></g>`;
    }

    const defs = `
      <defs>
        <radialGradient id="tiPlanet" cx="35%" cy="35%" r="70%">
          <stop offset="0" stop-color="#ffb070"/>
          <stop offset=".5" stop-color="#b8475a"/>
          <stop offset="1" stop-color="#3a1030"/>
        </radialGradient>
        <linearGradient id="tiDust" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#ff8a4c" stop-opacity="0"/>
          <stop offset="1" stop-color="#ff8a4c" stop-opacity=".35"/>
        </linearGradient>
        <filter id="tiSoft" x="-50%" y="-50%" width="200%" height="200%"><feGaussianBlur stdDeviation="18"/></filter>
      </defs>`;

    // A colossal broken ring: the ancient mechanism of balance.
    const ring = `
      <g class="ti-ring">
        <circle cx="800" cy="560" r="340" fill="none" stroke="#ffb26b" stroke-width="40" opacity=".08" filter="url(#tiSoft)"/>
        <circle cx="800" cy="560" r="340" fill="none" stroke="#24091a" stroke-width="30" stroke-dasharray="360 60 220 90 420 40 500" />
        <circle cx="800" cy="560" r="322" fill="none" stroke="#ffae6b" stroke-width="1.4" stroke-dasharray="360 60 220 90 420 40 500" opacity=".55"/>
        <circle cx="800" cy="560" r="300" fill="none" stroke="#ffcf9a" stroke-width="1" stroke-dasharray="3 14" opacity=".35" class="ti-glyphs"/>
      </g>`;

    const planet = `
      <g opacity=".9">
        <circle cx="1010" cy="150" r="96" fill="url(#tiPlanet)"/>
        <ellipse cx="968" cy="126" rx="16" ry="9" fill="#5a1838" opacity=".45"/><ellipse cx="1060" cy="196" rx="11" ry="6" fill="#5a1838" opacity=".4"/>
        <ellipse cx="1010" cy="150" rx="170" ry="24" fill="none" stroke="#ffc58f" stroke-width="2" opacity=".35" transform="rotate(-16 1010 150)"/>
      </g>`;

    const arches = `
      <path d="M520 1000 L520 760 Q590 690 660 760 L660 1000 L636 1000 L636 772 Q590 724 544 772 L544 1000 Z" fill="#1a0711"/>
      <path d="M980 1000 L992 740 L1010 700 L1050 716 L1062 790 L1070 1000 Z" fill="#1a0711"/>
      <path d="M1180 1000 L1180 800 Q1240 740 1300 800 L1300 1000 L1282 1000 L1282 812 Q1240 774 1198 812 L1198 1000 Z" fill="#1a0711" transform="rotate(6 1240 900)"/>`;

    return [
      layer('layer-far', `${defs}${planet}${ring}<rect y="560" width="1600" height="440" fill="url(#tiDust)"/>`),
      layer('layer-mid', `${debris}${ridge(r, 800, 70, 40, 'fill="#3d1226" opacity=".9"')}<g fill="#2a0c1c">${columns}</g>`),
      layer('layer-near', `${arches}${ridge(r, 930, 50, 30, 'fill="#0c0308"')}`)
    ].join('');
  }


  // ── Chapter IV · Nidavellir: a forge around a dying star ───
  function nidavellir() {
    const r = rng(97);
    const SX = 800;
    const SY = 330;

    // The forge ring: plated segments around the star, its far
    // half behind the star and its near half in front.
    const ringHalf = (from, to, front) => {
      let d = '';
      const count = 26;

      for (let i = 0; i < count; i++) {
        const a1 = from + (to - from) * (i / count);
        const a2 = from + (to - from) * ((i + 0.82) / count);
        const p = (a, k) => [SX + Math.cos(a) * 380 * k, SY + Math.sin(a) * 96 * k];
        const [x1, y1] = p(a1, 1);
        const [x2, y2] = p(a2, 1);
        const [x3, y3] = p(a2, 0.86);
        const [x4, y4] = p(a1, 0.86);
        d += `M${n(x1)} ${n(y1)} L${n(x2)} ${n(y2)} L${n(x3)} ${n(y3)} L${n(x4)} ${n(y4)} Z `;
      }

      return `<path d="${d}" fill="${front ? '#1a1018' : '#120a12'}" stroke="#ff9a4a" stroke-width="${front ? 1.6 : 1}" stroke-opacity="${front ? 0.75 : 0.4}"/>`;
    };

    const bolt = (x1, y1, x2, y2, rough) => {
      let pts = [[x1, y1], [x2, y2]];
      let d = rough;
      for (let pass = 0; pass < 5; pass++) {
        const next = [pts[0]];
        for (let k = 0; k < pts.length - 1; k++) {
          const [ax, ay] = pts[k];
          const [bx, by] = pts[k + 1];
          const len = Math.hypot(bx - ax, by - ay) || 1;
          const off = (r() - 0.5) * 2 * d;
          next.push([(ax + bx) / 2 - (by - ay) / len * off, (ay + by) / 2 + (bx - ax) / len * off], pts[k + 1]);
        }
        pts = next;
        d *= 0.55;
      }
      return 'M' + pts.map(([x, y]) => `${n(x)} ${n(y)}`).join(' L');
    };

    const bolts = [
      bolt(SX - 30, SY - 20, SX - 250, SY - 150, 40),
      bolt(SX + 40, SY + 10, SX + 270, SY - 120, 40)
    ].map((d, i) => `
      <g class="nv-bolt" style="--i:${i}">
        <path d="${d}" stroke="#5f9dff" stroke-width="8" opacity=".15"/>
        <path d="${d}" stroke="#cfe6ff" stroke-width="2.4" opacity=".75"/>
        <path d="${d}" stroke="#ffffff" stroke-width="1"/>
      </g>`).join('');

    // Ancient forge pylons, lit from the star.
    const pylon = (x, top, w, lean) => `
      <path d="M${x - w} 1000 L${x - w * 0.55 + lean} ${top + 40} L${x + lean} ${top} L${x + w * 0.55 + lean} ${top + 40} L${x + w} 1000 Z" fill="#0d080c"/>
      <path d="M${x + lean} ${top} L${x + w * 0.55 + lean} ${top + 40} L${x + w} 1000" fill="none" stroke="#ff9a4a" stroke-width="1.4" opacity=".55"/>
      <path d="M${x - w * 0.3 + lean * 0.5} ${top + 120} L${x + w * 0.3 + lean * 0.5} ${top + 120} M${x - w * 0.36 + lean * 0.4} ${top + 220} L${x + w * 0.36 + lean * 0.4} ${top + 220}" stroke="#ffb35a" stroke-width="1" opacity=".35"/>`;

    let cracks = '';
    for (let i = 0; i < 9; i++) {
      const x = 120 + r() * 1360;
      cracks += `<path d="M${n(x)} ${n(948 + r() * 10)} l${n(20 + r() * 50)} ${n(r() * 14 - 7)} l${n(20 + r() * 40)} ${n(r() * 12 - 6)}"/>`;
    }

    const defs = `
      <defs>
        <radialGradient id="nvStar">
          <stop offset="0" stop-color="#ffffff"/>
          <stop offset=".18" stop-color="#fff1c8"/>
          <stop offset=".4" stop-color="#ffb347" stop-opacity=".85"/>
          <stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/>
        </radialGradient>
        <radialGradient id="nvCorona">
          <stop offset="0" stop-color="#ffb347" stop-opacity=".35"/>
          <stop offset="1" stop-color="#ff6a2a" stop-opacity="0"/>
        </radialGradient>
        <linearGradient id="nvFloor" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stop-color="#2a140c"/>
          <stop offset="1" stop-color="#050306"/>
        </linearGradient>
      </defs>`;

    return [
      layer('layer-far', `${defs}
        <circle class="nv-corona" cx="${SX}" cy="${SY}" r="300" fill="url(#nvCorona)"/>
        ${ringHalf(Math.PI, Math.PI * 2, false)}
        <circle class="nv-star" cx="${SX}" cy="${SY}" r="120" fill="url(#nvStar)"/>
        <circle cx="${SX}" cy="${SY}" r="26" fill="#ffffff"/>
        <g fill="none" stroke-linecap="round" stroke-linejoin="round">${bolts}</g>
        ${ringHalf(0, Math.PI, true)}`),
      layer('layer-mid', `${pylon(330, 470, 70, 18)}${pylon(470, 600, 46, 8)}${pylon(1270, 450, 74, -18)}${pylon(1130, 590, 48, -8)}`),
      layer('layer-near', `<path d="M-20 1000 L-20 950 L300 936 L620 948 L980 944 L1300 934 L1620 950 L1620 1000 Z" fill="url(#nvFloor)"/>
        <g class="nv-cracks" fill="none" stroke="#ff8a3a" stroke-width="1.6" opacity=".7">${cracks}</g>`)
    ].join('');
  }


  const BUILDERS = { ny: newYork, wakanda, titan, nidavellir };

  // Two small artifacts per scene, in the side gutters (desktop).
  const ARTIFACTS = {
    ny: ['amulet', 'visor'],
    wakanda: ['mask', 'shield'],
    titan: ['helm', 'dome'],
    nidavellir: ['axe', 'totem']
  };


  // ── Scroll controller ───────────────────────────────────────

  let scenes = [];
  let chapters = [];
  let tops = [];
  let raf = 0;
  let currentScene = '';

  const motionQuery = window.matchMedia('(prefers-reduced-motion: reduce)');


  function build() {
    const host = document.getElementById('scenes');

    if (!host) return;

    host.insertAdjacentHTML('afterbegin', ORDER.map(name => `
      <div class="scene scene--${name}" data-scene="${name}">
        <div class="scene-sky"></div>
        ${BUILDERS[name]()}
        <div class="scene-atmos"></div>
        <div class="scene-artifacts">
          <span class="artifact artifact--left" data-artifact="${ARTIFACTS[name][0]}"></span>
          <span class="artifact artifact--right" data-artifact="${ARTIFACTS[name][1]}"></span>
        </div>
      </div>
    `).join(''));

    scenes = ORDER.map(name => host.querySelector(`.scene--${name}`));
    chapters = ORDER.map(name => document.querySelector(`.chapter[data-scene="${name}"]`));
  }


  // Chapter positions change as receipts and lists grow, so
  // they are re-measured whenever the page changes size.
  function measure() {
    tops = chapters.map(chapter =>
      chapter ? chapter.getBoundingClientRect().top + window.scrollY : 0
    );
    schedule();
  }


  function schedule() {
    if (!raf) raf = requestAnimationFrame(update);
  }


  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));


  function update() {
    raf = 0;

    if (!scenes.length) return;

    const vh = window.innerHeight;
    const docBottom = document.documentElement.scrollHeight - vh * 0.5;
    const probe = window.scrollY + vh * 0.5;
    const zone = vh * 0.42;

    // Boundary i sits where chapter i begins. The last boundaries
    // are pulled up if needed, so the final chapter's scene is
    // always fully reached at the bottom of a short page.
    const bounds = [];

    for (let i = 1; i < ORDER.length; i++) {
      const limit = docBottom - zone - (ORDER.length - 1 - i) * zone * 0.6;
      bounds.push(Math.min(tops[i], limit));
    }

    const t = bounds.map(b => clamp((probe - (b - zone)) / (2 * zone), 0, 1));

    const weights = ORDER.map((_, i) => {
      const enter = i === 0 ? 1 : t[i - 1];
      const leave = i === ORDER.length - 1 ? 0 : t[i];
      return enter * (1 - leave);
    });

    const reduce = motionQuery.matches;

    weights.forEach((w, i) => {
      const scene = scenes[i];

      scene.style.opacity = w.toFixed(3);
      scene.classList.toggle('is-dormant', w < 0.01);

      if (w >= 0.01 && !reduce) {
        // Parallax: how far the viewport is through this chapter.
        const start = i === 0 ? 0 : bounds[i - 1];
        const end = i === ORDER.length - 1 ? docBottom : bounds[i];
        const mid = (start + end) / 2;
        const p = clamp((probe - mid) / vh, -1.4, 1.4);

        scene.style.setProperty('--p', p.toFixed(3));
      }
    });

    let best = 0;

    weights.forEach((w, i) => {
      if (w > weights[best]) best = i;
    });

    const name = ORDER[best];

    if (name !== currentScene) {
      currentScene = name;
      document.documentElement.dataset.scene = name;
      if (typeof Shell !== 'undefined') Shell.setCurrent(NAV[name]);
    }

    if (typeof Cosmos !== 'undefined') Cosmos.setMood(weights);
  }


  function init() {
    build();

    window.addEventListener('scroll', schedule, { passive: true });
    window.addEventListener('resize', measure);

    if ('ResizeObserver' in window) {
      new ResizeObserver(measure).observe(document.getElementById('journey') || document.body);
    }

    if (motionQuery.addEventListener) {
      motionQuery.addEventListener('change', measure);
    }

    // Fonts change line heights after load.
    if (document.fonts && document.fonts.ready) {
      document.fonts.ready.then(measure);
    }

    measure();
  }


  return { init, measure };

})();
