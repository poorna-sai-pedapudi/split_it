
// ============================================================
// SPLITFINITY — ATMOSPHERE PARTICLES
// One light canvas shared by all four environments. Each scene
// has its own particles, weighted by how much of that scene is
// showing:
//   New York  — stars and an occasional shooting star
//   Wakanda   — drifting vibranium fireflies
//   Titan     — rising embers and dust
//   Forge     — rising sparks, a few blue-white
// About 30fps, static under reduced motion, paused when the
// page is hidden.
// ============================================================

'use strict';

const Cosmos = (() => {

  const canvas = document.getElementById('starfield');
  const ok = !!(canvas && canvas.getContext);
  const ctx = ok ? canvas.getContext('2d') : null;
  const reduceMotion = window.matchMedia('(prefers-reduced-motion: reduce)');

  const STAR_TINTS = ['#ffffff', '#ffffff', '#dcd6ff', '#bcd8ff', '#ffe2c4'];
  const FIREFLY_TINTS = ['#41e5c4', '#b76aff', '#8fa8ff', '#9dffb8'];
  const EMBER_TINTS = ['#ff8a4c', '#ffb26b', '#ff5f6d', '#ffd39a'];
  const FORGE_TINTS = ['#ffd27a', '#ffb347', '#ff8a3a', '#fff1c8', '#bfe2ff'];

  // Scene weights in order: ny, wakanda, titan, forge.
  let mood = [1, 0, 0, 0];

  let width = 0;
  let height = 0;
  let stars = [];
  let fireflies = [];
  let embers = [];
  let sparkles = [];
  let comet = null;
  let nextComet = 0;
  let raf = 0;
  let last = 0;

  const pick = list => list[Math.floor(Math.random() * list.length)];


  function seed() {
    const area = width * height;
    const stack = (count, make) => Array.from({ length: count }, make);

    stars = stack(Math.round(Math.min(160, area / 5600)), () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.05 + 0.25,
      z: Math.random() * 0.8 + 0.2,
      t: Math.random() * Math.PI * 2,
      c: pick(STAR_TINTS)
    }));

    const few = Math.round(Math.min(42, area / 20000)) + 10;

    fireflies = stack(few, () => ({
      x: Math.random() * width,
      y: height * (0.35 + Math.random() * 0.65),
      r: Math.random() * 1.4 + 0.8,
      t: Math.random() * Math.PI * 2,
      s: Math.random() * 0.6 + 0.3,
      c: pick(FIREFLY_TINTS)
    }));

    embers = stack(few + 8, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.3 + 0.5,
      t: Math.random() * Math.PI * 2,
      s: Math.random() * 0.8 + 0.4,
      dust: Math.random() < 0.45,
      c: pick(EMBER_TINTS)
    }));

    sparkles = stack(few, () => ({
      x: Math.random() * width,
      y: Math.random() * height,
      r: Math.random() * 1.2 + 0.6,
      t: Math.random() * Math.PI * 2,
      s: Math.random() * 0.7 + 0.4,
      c: pick(FORGE_TINTS)
    }));
  }


  function resize() {
    if (!ok) return;

    const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
    const widthChanged = window.innerWidth !== width;

    width = window.innerWidth;
    height = window.innerHeight;

    canvas.width = Math.round(width * dpr);
    canvas.height = Math.round(height * dpr);
    canvas.style.width = `${width}px`;
    canvas.style.height = `${height}px`;

    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);

    // Mobile browsers change the height when the address bar
    // moves; only reseed when the width really changes.
    if (widthChanged || !stars.length) seed();

    draw(performance.now());
  }


  function dot(x, y, r, alpha, color) {
    if (alpha <= 0.01) return;
    ctx.globalAlpha = Math.min(1, alpha);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }


  function draw(time) {
    ctx.clearRect(0, 0, width, height);

    const [ny, wk, ti, bf] = mood;

    // Stars belong to every sky, brightest over New York and
    // the forge's dark space, dimmed by Titan's dust.
    const starLight = 0.35 + 0.65 * ny + 0.4 * bf - 0.15 * ti;

    for (const s of stars) {
      const twinkle = 0.55 + 0.45 * Math.sin(s.t + time * 0.0011 * s.z);
      dot(s.x, s.y, s.r, twinkle * s.z * starLight, s.c);
    }

    if (wk > 0.01) {
      ctx.shadowBlur = 8;

      for (const f of fireflies) {
        const glow = 0.4 + 0.6 * Math.max(0, Math.sin(f.t + time * 0.0017 * f.s));
        ctx.shadowColor = f.c;
        dot(f.x, f.y, f.r, glow * wk * 0.85, f.c);
      }

      ctx.shadowBlur = 0;
    }

    if (ti > 0.01) {
      for (const e of embers) {
        const flicker = 0.6 + 0.4 * Math.sin(e.t + time * 0.004 * e.s);
        dot(e.x, e.y, e.dust ? e.r * 0.8 : e.r, (e.dust ? 0.35 : 0.85) * flicker * ti, e.dust ? '#d8a890' : e.c);
      }
    }

    if (bf > 0.01) {
      // Forge sparks: warm motes rising from below, with the
      // odd blue-white spark from the lightning.
      for (const p of sparkles) {
        const flicker = 0.55 + 0.45 * Math.sin(p.t + time * 0.006 * p.s);
        const fade = Math.min(1, p.y / (height * 0.35));
        dot(p.x, p.y, p.r, flicker * fade * bf, p.c);
      }
    }

    if (comet) {
      const p = (time - comet.start) / comet.duration;

      if (p >= 1) {
        comet = null;
      } else {
        const x = comet.x + comet.dx * p;
        const y = comet.y + comet.dy * p;
        const tail = ctx.createLinearGradient(x, y, x - comet.dx * 0.18, y - comet.dy * 0.18);

        tail.addColorStop(0, 'rgba(255,255,255,0.9)');
        tail.addColorStop(1, 'rgba(255,255,255,0)');

        ctx.globalAlpha = Math.sin(p * Math.PI) * (ny + bf);
        ctx.strokeStyle = tail;
        ctx.lineWidth = 1.4;
        ctx.beginPath();
        ctx.moveTo(x, y);
        ctx.lineTo(x - comet.dx * 0.18, y - comet.dy * 0.18);
        ctx.stroke();
      }
    }

    ctx.globalAlpha = 1;
  }


  function wrapY(p, min, max) {
    if (p.y < min) {
      p.y = max;
      p.x = Math.random() * width;
    } else if (p.y > max) {
      p.y = min;
      p.x = Math.random() * width;
    }
  }


  function frame(time) {
    raf = requestAnimationFrame(frame);

    // About 30 frames per second is plenty for a backdrop.
    if (time - last < 33) return;

    const step = Math.min(64, time - last) / 16;
    last = time;

    const [ny, wk, ti, bf] = mood;

    for (const s of stars) {
      s.y -= s.z * 0.05 * step;
      wrapY(s, -2, height + 2);
    }

    // Only the particles that are showing are moved.
    if (wk > 0.01) {
      for (const f of fireflies) {
        f.x += Math.sin(time * 0.0006 * f.s + f.t) * 0.35 * step;
        f.y -= 0.12 * f.s * step;
        wrapY(f, height * 0.3, height + 4);
      }
    }

    if (ti > 0.01) {
      for (const e of embers) {
        e.y -= (e.dust ? 0.12 : 0.45) * e.s * step;
        e.x += (e.dust ? 0.25 : Math.sin(time * 0.001 + e.t) * 0.3) * step;
        if (e.x > width + 4) e.x = -4;
        wrapY(e, -4, height + 4);
      }
    }

    if (bf > 0.01) {
      for (const p of sparkles) {
        p.y -= 0.55 * p.s * step;
        p.x += Math.sin(time * 0.0012 + p.t) * 0.25 * step;
        wrapY(p, -4, height + 4);
      }
    }

    if (!comet && time > nextComet && ny + bf > 0.5) {
      comet = {
        start: time,
        duration: 900,
        x: Math.random() * width * 0.7 + width * 0.3,
        y: Math.random() * height * 0.35,
        dx: -(width * 0.45),
        dy: height * 0.22
      };

      nextComet = time + 7000 + Math.random() * 9000;
    }

    draw(time);
  }


  const running = () => !reduceMotion.matches && !document.hidden;


  function start() {
    if (!ok) return;

    cancelAnimationFrame(raf);
    raf = 0;

    if (!running()) {
      draw(performance.now());
      return;
    }

    last = performance.now();
    nextComet = last + 4000;
    raf = requestAnimationFrame(frame);
  }


  // Called by the scene controller as the reader scrolls.
  function setMood(weights) {
    if (!ok || !weights || weights.length !== 4) return;

    mood = weights.slice();

    // With motion paused, redraw the still frame for the new mix.
    if (!raf) draw(performance.now());
  }


  if (ok) {
    let resizeTimer = 0;

    window.addEventListener('resize', () => {
      clearTimeout(resizeTimer);
      resizeTimer = setTimeout(resize, 150);
    });

    document.addEventListener('visibilitychange', start);

    if (reduceMotion.addEventListener) {
      reduceMotion.addEventListener('change', start);
    }

    resize();
    start();
  }


  return { setMood };

})();
