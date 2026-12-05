// ============================================================
// SPLITFINITY — RECEIPT PHOTO PREPARATION
// Large photos are re-encoded in the browser before scanning so
// each request stays small: faster uploads on mobile data, and
// well inside the Cloudflare Worker's free CPU budget.
//
//   • Small photos and PDFs are sent exactly as uploaded.
//   • The original file is never changed; the smaller copy is
//     kept alongside it and reused if the receipt is rescanned.
//   • Readability first: photos are never shrunk below 1600 px
//     on their short side (or their own size, if smaller) and
//     never below JPEG quality 0.75. If that is still large, the
//     photo is sent at that floor rather than degraded further.
//   • Orientation follows the photo's EXIF data (the browser
//     applies it when decoding).
//   • Photos the browser cannot decode (e.g. HEIC outside
//     Safari) are sent unchanged.
// ============================================================

'use strict';

const ReceiptImage = (() => {
  const MB = 1024 * 1024;

  // Budget for all photos of one scan, and the per-photo range.
  const TOTAL_TARGET = 4.5 * MB;
  const MAX_PER_PHOTO = 2 * MB;
  const MIN_PER_PHOTO = 1 * MB;

  // The scanner refuses requests over 16 MB (base64 JSON).
  const REQUEST_LIMIT = 15.5 * MB;

  // Readability floors.
  const MIN_SHORT_SIDE = 1600;
  const MIN_QUALITY = 0.75;

  // Tried in order until one fits the target: [max pixels, quality].
  // Full resolution is kept as long as possible: small print
  // depends more on pixels than on JPEG quality.
  const LADDER = [
    [12.6e6, 0.85],
    [12.6e6, 0.78],
    [8.4e6, 0.78],
    [4.8e6, 0.75]
  ];

  const COMPRESSIBLE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);

  const rawSize = b64 => Math.floor((b64.length * 3) / 4);

  function targetFor(count) {
    return Math.max(MIN_PER_PHOTO, Math.min(MAX_PER_PHOTO, TOTAL_TARGET / Math.max(1, count)));
  }

  // decode() runs off the main thread, so drawing afterwards does
  // not freeze the page while a 12–48 MP photo is decompressed.
  async function loadImage(blob) {
    const url = URL.createObjectURL(blob);
    const img = new Image();
    img.decoding = 'async';
    img.src = url;
    try {
      await img.decode();
    } catch (e) {
      URL.revokeObjectURL(url);
      throw e;
    }
    return { img, url };
  }

  const encode = (canvas, quality) =>
    new Promise(resolve => canvas.toBlob(resolve, 'image/jpeg', quality));

  const blobToBase64 = blob => new Promise((resolve, reject) => {
    const r = new FileReader();
    r.onload = () => resolve(String(r.result).split(',')[1]);
    r.onerror = () => reject(r.error);
    r.readAsDataURL(blob);
  });

  // Scale for a pixel budget without letting the short side drop
  // below the readability floor.
  function scaleFor(w, h, maxPixels) {
    const byArea = Math.min(1, Math.sqrt(maxPixels / (w * h)));
    const floor = Math.min(1, MIN_SHORT_SIDE / Math.min(w, h));
    return Math.max(byArea, floor);
  }

  // Returns { b64, type, bytes, width, height, quality } for a
  // smaller JPEG, or null when the photo should go as it is.
  async function shrink(file, target) {
    let loaded;
    try {
      loaded = await loadImage(file);
    } catch {
      return null;  // not decodable here (e.g. HEIC in Chrome)
    }

    const { img, url } = loaded;
    const w0 = img.naturalWidth;
    const h0 = img.naturalHeight;
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d', { alpha: false });
    let best = null;
    let drawnScale = 0;

    try {
      if (!w0 || !h0 || !ctx) return null;

      for (const [maxPixels, quality] of LADDER) {
        const s = scaleFor(w0, h0, maxPixels);

        // Lowering quality alone saves about a third; when the last
        // try was far over target, go straight to fewer pixels.
        if (best && s === drawnScale && best.blob.size > target * 1.6) continue;

        if (s !== drawnScale) {
          const w = Math.max(1, Math.round(w0 * s));
          const h = Math.max(1, Math.round(h0 * s));
          canvas.width = w;
          canvas.height = h;
          ctx.fillStyle = '#fff';  // transparent PNGs: white paper
          ctx.fillRect(0, 0, w, h);
          ctx.imageSmoothingEnabled = true;
          ctx.imageSmoothingQuality = 'medium';  // 'high' is ~5x slower, same result at these scales
          // The decoded image is already upright (EXIF applied).
          ctx.drawImage(img, 0, 0, w, h);
          drawnScale = s;
        }

        const blob = await encode(canvas, Math.max(MIN_QUALITY, quality));
        if (!blob) break;

        if (!best || blob.size < best.blob.size) {
          best = { blob, width: canvas.width, height: canvas.height, quality };
        }

        if (blob.size <= target) break;
      }
    } finally {
      URL.revokeObjectURL(url);
      canvas.width = canvas.height = 0;  // release memory (iOS)
    }

    // Only worth it when clearly smaller than the original.
    if (!best || best.blob.size > file.size * 0.9) return null;

    return {
      b64: await blobToBase64(best.blob),
      type: 'image/jpeg',
      bytes: best.blob.size,
      width: best.width,
      height: best.height,
      quality: best.quality
    };
  }

  /**
   * Returns what to send for each upload: [{ b64, type }].
   * `onBusy` is called once if any photo needs preparing.
   */
  async function prepare(uploads, onBusy) {
    const target = targetFor(uploads.length);
    let announced = false;
    const out = [];

    for (const u of uploads) {
      const size = u.size || rawSize(u.b64);
      const eligible = u.file && COMPRESSIBLE.has(u.type) && size > target;

      if (!eligible) {
        out.push({ b64: u.b64, type: u.type });
        continue;
      }

      // Cached per target, so a rescan is instant.
      if (!u.prepared || u.prepared.target !== target) {
        if (!announced && onBusy) {
          onBusy();
          announced = true;
        }
        // Let the status text paint before the work starts.
        await new Promise(r => setTimeout(r, 30));
        u.prepared = { target, result: await shrink(u.file, target) };
      }

      const r = u.prepared.result;
      out.push(r ? { b64: r.b64, type: r.type } : { b64: u.b64, type: u.type });
    }

    const total = out.reduce((s, x) => s + x.b64.length, 0);
    if (total > REQUEST_LIMIT) {
      const mb = (total / MB).toFixed(1);
      throw new Error(
        out.length > 1
          ? `These photos are too large to scan together (${mb} MB). Scan fewer pages at a time.`
          : `This file is too large to scan (${mb} MB). Try a smaller photo or PDF.`
      );
    }

    return out;
  }

  return { prepare, targetFor, _shrink: shrink };
})();
