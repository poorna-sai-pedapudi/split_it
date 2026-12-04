
// ============================================================
// SPLITFINITY — PDF REPORT (Infinity Edition)
// Draws the expense report with jsPDF vector graphics: a dark
// cosmic page, gold accents, the six stones cut exactly like
// the app's gem component (Gem.GEOMETRY) and angular panels.
//
// All text is real PDF text (selectable and searchable). Every
// amount comes from the calculation engine's result; nothing
// is recalculated here.
//
// PdfReport.build(data) → jsPDF document. `data` is the object
// returned by getExportData() in export.js.
// ============================================================

'use strict';

const PdfReport = (() => {

  const W = 210;
  const H = 297;
  const M = 14;
  const CW = W - M * 2;

  const TOP_FIRST = 0;      // first page draws its own masthead
  const TOP_NEXT = 30;      // content start on continuation pages
  const BOTTOM = 279;       // content must end above the footer

  const C = {
    space: [7, 6, 14],
    panel: [19, 16, 36],
    panel2: [26, 22, 48],
    line: [62, 56, 96],
    text: [244, 241, 255],
    text2: [196, 190, 222],
    muted: [150, 143, 182],
    gold: [240, 200, 98],
    goldDeep: [177, 123, 35],
    goldPale: [255, 236, 178],
    green: [65, 229, 138],
    blue: [127, 184, 255],
    red: [255, 107, 107]
  };

  // The six stones, in the app's order.
  const STONES = ['#499BFF', '#FFD84B', '#FF5151', '#B76AFF', '#41E58A', '#FF963D'];

  const REPORT_NAMES = {
    quick: 'Quick Summary',
    detailed: 'Detailed Report',
    custom: 'Custom Report'
  };

  const TAX_MODES = {
    equal: 'Equal split',
    proportional: 'Proportional',
    custom: 'Custom amounts'
  };

  const TAGLINE = 'Perfectly balanced, as all bills should be.';


  const rgb = hex => {
    const h = String(hex || '#ffffff').replace('#', '');
    const v = h.length === 3 ? h.split('').map(c => c + c).join('') : h.padEnd(6, 'f');
    return [0, 2, 4].map(i => parseInt(v.slice(i, i + 2), 16) || 0);
  };

  const mix = (a, b, t) => a.map((v, i) => Math.round(v + (b[i] - v) * t));


  function build(data) {
    if (!window.jspdf?.jsPDF) {
      throw new Error('PDF library could not be loaded');
    }

    const { jsPDF } = window.jspdf;
    const doc = new jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4', compress: true });

    const { result, options } = data;
    const money = cents => formatMoney(cents, 'USD');
    const reportName = REPORT_NAMES[data.mode] || REPORT_NAMES.detailed;

    let y = 0;


    // ── Drawing primitives ──────────────────────────────────

    const gstates = {};

    function alpha(a) {
      const key = Math.round(a * 100) / 100;
      if (!gstates[key]) gstates[key] = new doc.GState({ opacity: key, 'stroke-opacity': key });
      doc.setGState(gstates[key]);
    }

    const fill = c => doc.setFillColor(c[0], c[1], c[2]);
    const stroke = c => doc.setDrawColor(c[0], c[1], c[2]);
    const ink = c => doc.setTextColor(c[0], c[1], c[2]);

    function font(size, style = 'normal') {
      doc.setFont('helvetica', style);
      doc.setFontSize(size);
    }

    function text(str, x, yy, opts = {}) {
      font(opts.size || 10, opts.style || 'normal');
      ink(opts.color || C.text);
      const o = {};
      if (opts.align) o.align = opts.align;
      if (opts.charSpace) o.charSpace = opts.charSpace;
      doc.text(String(str), x, yy, o);
    }

    // Closed polygon from absolute points.
    function poly(points, style) {
      const [x0, y0] = points[0];
      const rel = [];
      for (let i = 1; i < points.length; i++) {
        rel.push([points[i][0] - points[i - 1][0], points[i][1] - points[i - 1][1]]);
      }
      doc.lines(rel, x0, y0, [1, 1], style, true);
    }

    // Angular panel: top-left and bottom-right corners cut.
    function panel(x, yy, w, h, cut = 3) {
      return [[x + cut, yy], [x + w, yy], [x + w, yy + h - cut], [x + w - cut, yy + h], [x, yy + h], [x, yy + cut]];
    }

    // Soft radial glow from stacked translucent circles.
    function glow(cx, cy, r, color, strength = 0.05, steps = 9) {
      fill(color);
      alpha(strength);
      for (let k = steps; k >= 1; k--) doc.circle(cx, cy, (r * k) / steps, 'F');
      alpha(1);
    }

    // Hairline that fades towards both ends.
    function energyLine(x1, x2, yy, color = C.gold, peak = 0.75, width = 0.25) {
      const n = 24;
      doc.setLineWidth(width);
      stroke(color);
      for (let k = 0; k < n; k++) {
        const t = (k + 0.5) / n;
        alpha(Math.max(0.03, peak * Math.sin(Math.PI * t)));
        doc.line(x1 + ((x2 - x1) * k) / n, yy, x1 + ((x2 - x1) * (k + 1)) / n, yy);
      }
      alpha(1);
    }

    // Small faceted diamond used as a bullet.
    function rhombus(cx, cy, s, color) {
      fill(color);
      poly([[cx, cy - s], [cx + s * 0.7, cy], [cx, cy + s], [cx - s * 0.7, cy]], 'F');
    }


    // ── The gemstone (same cut as the app's Gem component) ──

    const G = (typeof Gem !== 'undefined' && Gem.GEOMETRY) || null;

    function gem(cx, cy, h, hex, opts = {}) {
      const color = rgb(hex);

      if (!G) {
        rhombus(cx, cy, h / 2, color);
        return;
      }

      const k = h / G.height;
      const ox = cx - (G.width / 2) * k;
      const oy = cy - (G.height / 2) * k;
      const P = list => list.map(([px, py]) => [ox + px * k, oy + py * k]);

      if (opts.glow !== false) glow(cx, cy, h * 0.9, color, 0.035, 12);

      // Body.
      fill(color);
      poly(P(G.outer), 'F');

      // Facets: white lightens, black darkens.
      for (const { poly: f, value } of G.facets) {
        const a = Math.min(0.5, Math.abs(value) * 0.62);
        if (a < 0.02) continue;
        fill(value > 0 ? [255, 255, 255] : [0, 0, 0]);
        alpha(a);
        poly(P(f), 'F');
      }

      // Facet edges.
      doc.setLineWidth(Math.max(0.05, 0.55 * k));
      stroke([255, 255, 255]);
      alpha(0.2);
      for (const { poly: f } of G.facets) poly(P(f), 'S');

      // Bright core.
      fill([255, 255, 255]);
      for (const [s, a] of [[1, 0.1], [0.66, 0.14], [0.34, 0.22]]) {
        alpha(a);
        doc.ellipse(ox + 50 * k, oy + 66 * k, 25 * k * s, 31 * k * s, 'F');
      }

      // Rim.
      alpha(0.55);
      doc.setLineWidth(Math.max(0.08, 1.6 * k));
      poly(P(G.outer), 'S');

      // Glint.
      alpha(0.95);
      const gx = 33;
      const gy = 30.5;
      poly(P([[gx, gy - 9.5], [gx + 2.2, gy - 2.2], [gx + 9.5, gy], [gx + 2.2, gy + 2.2], [gx, gy + 9.5], [gx - 2.2, gy + 2.2], [gx - 9.5, gy], [gx - 2.2, gy - 2.2]]), 'F');
      alpha(1);
    }


    // The infinity mark: a lemniscate drawn in the stone colours.
    function infinity(cx, cy, a, width = 0.7) {
      const n = 72;
      const at = t => {
        const d = 1 + Math.sin(t) ** 2;
        return [cx + (a * Math.cos(t)) / d, cy + (a * Math.sin(t) * Math.cos(t)) / d];
      };
      const cols = STONES.map(rgb);
      doc.setLineWidth(width);
      doc.setLineCap('round');
      for (let i = 0; i < n; i++) {
        const t1 = (i / n) * Math.PI * 2;
        const t2 = ((i + 1) / n) * Math.PI * 2;
        const u = (i / n) * cols.length;
        const c = mix(cols[Math.floor(u) % cols.length], cols[(Math.floor(u) + 1) % cols.length], u % 1);
        stroke(c);
        const [x1, y1] = at(t1);
        const [x2, y2] = at(t2);
        doc.line(x1, y1, x2, y2);
      }
      doc.setLineCap('butt');
    }


    // ── Page furniture ──────────────────────────────────────

    // Seeded stars so every page has the same sky.
    function rand(seed) {
      return () => {
        seed = (seed * 16807) % 2147483647;
        return (seed - 1) / 2147483646;
      };
    }

    function background() {
      fill(C.space);
      doc.rect(0, 0, W, H, 'F');

      glow(W - 10, 18, 130, [110, 60, 200], 0.012, 28);
      glow(-10, H - 30, 120, [200, 120, 40], 0.011, 28);
      glow(W * 0.5, H * 0.55, 100, [40, 70, 150], 0.007, 24);

      const r = rand(7);
      fill([255, 255, 255]);
      for (let i = 0; i < 160; i++) {
        const x = r() * W;
        const sy = r() * H;
        const s = 0.12 + r() * 0.32;
        const a = 0.18 + r() * 0.5;
        const inMargin = x < M - 2 || x > W - M + 2 || sy < 8 || sy > H - 4;
        if (!inMargin) continue;
        alpha(a);
        doc.circle(x, sy, s, 'F');
      }
      alpha(1);

      // Thin gold frame lines at the page edges.
      energyLine(M, W - M, 6, C.gold, 0.35, 0.2);
    }

    function masthead() {
      // Brand.
      infinity(M + 8, 17, 8, 0.85);
      text('SPLITFINITY', M + 20, 19.2, { size: 17, style: 'bold', color: C.text, charSpace: 1.4 });
      text(TAGLINE, M + 20.4, 25.4, { size: 8.6, style: 'italic', color: C.goldPale });

      // Six stones, top right.
      STONES.forEach((hex, i) => gem(W - M - 4 - (5 - i) * 8.4, 18, 8.6, hex));

      energyLine(M, W - M, 33, C.gold, 0.8, 0.3);
      rhombus(W / 2, 33, 1.2, C.gold);

      // Report title.
      text(reportName.toUpperCase(), M, 43, { size: 8, style: 'bold', color: C.gold, charSpace: 1.2 });

      font(22, 'bold');
      const lines = doc.splitTextToSize(data.store, CW);
      let ty = 52;
      lines.slice(0, 2).forEach(line => {
        text(line, M, ty, { size: 22, style: 'bold', color: C.text });
        ty += 9;
      });

      const productCount = data.items.filter(i => i.kind === 'product').length;
      const meta = [
        `Purchased ${formatPurchaseDate(data.purchaseDate)}`,
        `${data.people.length} participant${data.people.length === 1 ? '' : 's'}`,
        `${productCount} item${productCount === 1 ? '' : 's'}`
      ].join('   ·   ');

      text(meta, M, ty - 2, { size: 9, color: C.text2 });
      y = ty + 6;
    }

    function runningHeader() {
      infinity(M + 5, 14, 5, 0.6);
      text('SPLITFINITY', M + 12.5, 15.6, { size: 9.5, style: 'bold', color: C.text, charSpace: 1 });

      font(8.5, 'normal');
      const right = `${data.store}  ·  ${reportName}`;
      const clipped = doc.splitTextToSize(right, 110)[0];
      text(clipped, W - M, 15.6, { size: 8.5, color: C.text2, align: 'right' });

      energyLine(M, W - M, 21, C.gold, 0.6, 0.25);
      y = TOP_NEXT;
    }

    function newPage() {
      doc.addPage();
      background();
      runningHeader();
    }

    function ensure(h) {
      if (y + h > BOTTOM) {
        newPage();
        return true;
      }
      return false;
    }

    function footers() {
      const total = doc.getNumberOfPages();

      for (let p = 1; p <= total; p++) {
        doc.setPage(p);
        energyLine(M, W - M, 285, C.gold, 0.5, 0.2);
        STONES.forEach((hex, i) => {
          fill(rgb(hex));
          alpha(0.9);
          doc.circle(W / 2 - 7.5 + i * 3, 289.6, 0.55, 'F');
        });
        alpha(1);
        text(`Splitfinity  ·  ${TAGLINE}`, M, 290.6, { size: 7.2, color: C.muted });
        text(`Page ${p} of ${total}`, W - M, 290.6, { size: 7.2, style: 'bold', color: C.text2, align: 'right' });
      }
    }


    // ── Section heading ─────────────────────────────────────

    function section(title, note, minBody = 24) {
      ensure(14 + minBody);
      rhombus(M + 1.2, y - 1.4, 1.6, C.gold);
      text(title, M + 5, y, { size: 13, style: 'bold', color: C.text });
      font(13, 'bold');
      const tw = doc.getTextWidth(title);
      if (note) {
        text(note, M + 8 + tw, y, { size: 8, color: C.muted });
      }
      energyLine(M, W - M, y + 3.2, C.gold, 0.55, 0.25);
      y += 9;
    }


    // ── Shared derived values (from the engine's output) ────

    const itemById = new Map(data.items.map(item => [item.id, item]));

    const receiptCheck = data.hasReceiptTotal
      ? validateReceipt(data.receiptTotalCents, result.grandTotalCents)
      : null;

    const balanced = result.isBalanced && (!receiptCheck || receiptCheck.isBalanced);
    const status = !balanced ? 'unbalanced' : data.hasReceiptTotal ? 'verified' : 'manual';

    // Amount per kind, summed from the engine's breakdown.
    const sumKind = kind => data.people.reduce((sum, person) =>
      sum + (result.breakdown[person.name] || [])
        .filter(entry => (entry.kind || itemById.get(entry.itemId)?.kind) === kind)
        .reduce((s, entry) => s + entry.shareCents, 0), 0);

    const productCents = data.people.reduce((s, p) => s + (result.productSubtotals?.[p.name] || 0), 0);
    const taxCents = sumKind('tax');
    const tipCents = sumKind('tip');

    const taxItem = data.items.find(item => item.kind === 'tax');
    const taxModeLabel = taxItem ? (TAX_MODES[taxItem.taxMode] || TAX_MODES.equal) : '';

    const productsOf = name => (result.breakdown[name] || [])
      .filter(entry => (entry.kind || itemById.get(entry.itemId)?.kind) === 'product');


    // ── Status badge ────────────────────────────────────────
    // Wording, not colour alone, carries the status.

    const STATUS = {
      verified: {
        color: C.green,
        title: 'RECEIPT VERIFIED',
        note: () => `Matches the scanned receipt total of ${money(data.receiptTotalCents)}`
      },
      manual: {
        color: C.blue,
        title: 'BALANCED · MANUAL ENTRY',
        note: () => 'Allocations balance. Not verified against a scanned receipt.'
      },
      unbalanced: {
        color: C.red,
        title: 'NOT BALANCED',
        note: () => 'Allocations do not match the bill total.'
      }
    };

    function statusIcon(cx, cy, r, kind, color) {
      stroke(color);
      doc.setLineWidth(0.5);
      doc.circle(cx, cy, r, 'S');
      doc.setLineWidth(0.6);
      doc.setLineCap('round');
      if (kind === 'verified') {
        doc.line(cx - r * 0.45, cy, cx - r * 0.1, cy + r * 0.38);
        doc.line(cx - r * 0.1, cy + r * 0.38, cx + r * 0.5, cy - r * 0.35);
      } else if (kind === 'manual') {
        doc.line(cx - r * 0.45, cy - r * 0.2, cx + r * 0.45, cy - r * 0.2);
        doc.line(cx - r * 0.45, cy + r * 0.2, cx + r * 0.45, cy + r * 0.2);
      } else {
        doc.line(cx, cy - r * 0.45, cx, cy + r * 0.1);
        doc.circle(cx, cy + r * 0.4, 0.15, 'S');
      }
      doc.setLineCap('butt');
    }


    // ── Total panel ─────────────────────────────────────────

    function totalPanel() {
      const h = 40;
      ensure(h + 6);

      const x = M;
      const top = y;

      glow(x + 40, top + 18, 46, C.gold, 0.01, 18);
      fill(C.panel);
      alpha(0.92);
      poly(panel(x, top, CW, h, 5), 'F');
      alpha(1);
      stroke(C.gold);
      doc.setLineWidth(0.35);
      alpha(0.7);
      poly(panel(x, top, CW, h, 5), 'S');
      alpha(1);

      // Gold corner accents.
      stroke(C.goldPale);
      doc.setLineWidth(0.6);
      doc.line(x, top + 5, x + 5, top);
      doc.line(x + CW - 5, top + h, x + CW, top + h - 5);

      text('TOTAL BILL', x + 8, top + 10, { size: 8, style: 'bold', color: C.gold, charSpace: 1.1 });
      text(money(result.grandTotalCents), x + 8, top + 25, { size: 30, style: 'bold', color: C.text });
      text(`Allocated across ${data.people.length} participant${data.people.length === 1 ? '' : 's'}`, x + 8, top + 33, { size: 8.5, color: C.text2 });

      // Verification, on the right.
      const s = STATUS[status];
      const bx = x + CW * 0.56;
      const bw = CW * 0.44 - 7;
      const by = top + 7;
      const bh = 26;

      fill(s.color);
      alpha(0.08);
      poly(panel(bx, by, bw, bh, 3), 'F');
      alpha(0.55);
      stroke(s.color);
      doc.setLineWidth(0.3);
      poly(panel(bx, by, bw, bh, 3), 'S');
      alpha(1);

      statusIcon(bx + 7, by + 8, 3.2, status, s.color);
      text(s.title, bx + 13, by + 9.2, { size: 8.4, style: 'bold', color: s.color, charSpace: 0.4 });

      font(7.8, 'normal');
      const lines = doc.splitTextToSize(s.note(), bw - 9);
      lines.slice(0, 3).forEach((line, i) => text(line, bx + 4.5, by + 16 + i * 3.8, { size: 7.8, color: C.text2 }));

      y = top + h + 6;

      // Figures strip.
      const stats = [
        ['ITEMS SUBTOTAL', money(productCents)],
        ['TAX', taxItem ? money(taxCents) : 'None'],
        ...(tipCents ? [['TIP', money(tipCents)]] : []),
        ['ALLOCATED', money(result.allocatedCents)]
      ];

      const sw = (CW - (stats.length - 1) * 3) / stats.length;
      stats.forEach(([label, value], i) => {
        const sx = M + i * (sw + 3);
        fill(C.panel);
        alpha(0.85);
        poly(panel(sx, y, sw, 14, 2), 'F');
        alpha(1);
        stroke(C.line);
        doc.setLineWidth(0.2);
        poly(panel(sx, y, sw, 14, 2), 'S');
        text(label, sx + 4, y + 5.2, { size: 6.4, style: 'bold', color: C.muted, charSpace: 0.6 });
        text(value, sx + 4, y + 11, { size: 10.5, style: 'bold', color: C.text });
      });

      y += 22;
    }


    // ── Individual totals: always included ──────────────────

    function individualTotals() {
      section('Individual Totals', null, 22);

      const total = result.allocatedCents || 0;
      const showPct = data.people.length > 1 && total > 0;
      const maxCents = Math.max(1, ...data.people.map(p => result.totals[p.name] || 0));

      data.people.forEach(person => {
        const h = 18;
        ensure(h + 3);

        const color = rgb(person.color);
        const cents = result.totals[person.name] || 0;
        const count = productsOf(person.name).length;

        fill(C.panel);
        alpha(0.9);
        poly(panel(M, y, CW, h, 3), 'F');
        alpha(1);
        fill(color);
        alpha(0.07);
        poly(panel(M, y, CW, h, 3), 'F');
        alpha(1);
        stroke(color);
        alpha(0.45);
        doc.setLineWidth(0.25);
        poly(panel(M, y, CW, h, 3), 'S');
        alpha(1);

        fill(color);
        doc.rect(M, y + 3, 1.3, h - 3, 'F');

        gem(M + 10, y + h / 2, 11, person.color);

        // Name: shrink a little for long names, then trim.
        let size = 12;
        font(size, 'bold');
        const nameRoom = CW - 82;
        while (doc.getTextWidth(person.name) > nameRoom && size > 9) {
          size -= 0.5;
          font(size, 'bold');
        }
        let name = person.name;
        if (doc.getTextWidth(name) > nameRoom) {
          while (name.length > 1 && doc.getTextWidth(`${name}…`) > nameRoom) name = name.slice(0, -1);
          name = `${name}…`;
        }
        text(name, M + 19, y + 7.4, { size, style: 'bold', color: C.text });

        const sub = [`${count} item${count === 1 ? '' : 's'}`];
        if (showPct) sub.push(`${((cents / total) * 100).toFixed(1)}% of total`);
        text(sub.join('   ·   '), M + 19, y + 12.2, { size: 7.8, color: C.text2 });

        // Proportional bar.
        const bx = M + 19;
        const bw = CW - 68;
        fill([255, 255, 255]);
        alpha(0.08);
        doc.rect(bx, y + 14.2, bw, 1.3, 'F');
        alpha(1);
        fill(color);
        doc.rect(bx, y + 14.2, Math.max(0.6, (bw * cents) / maxCents), 1.3, 'F');

        text(money(cents), M + CW - 6, y + 11.2, { size: 14, style: 'bold', color: C.text, align: 'right' });

        y += h + 2.6;
      });

      y += 1;
      text('Total allocated', M + CW - 42, y + 3.6, { size: 8.5, color: C.text2, align: 'right' });
      text(money(result.allocatedCents), M + CW - 6, y + 3.8, { size: 11, style: 'bold', color: C.gold, align: 'right' });
      y += 12;
    }


    // ── Complete receipt ────────────────────────────────────

    const COL = {
      no: M + 2,
      name: M + 11,
      nameW: CW - 11 - 58 - 26,
      who: M + CW - 58 - 22,
      whoW: 50,
      amount: M + CW - 3
    };

    function tableHead(label) {
      ensure(16);
      text(label, COL.name, y, { size: 6.8, style: 'bold', color: C.gold, charSpace: 0.8 });
      text('#', COL.no, y, { size: 6.8, style: 'bold', color: C.gold });
      text('SHARED BY', COL.who, y, { size: 6.8, style: 'bold', color: C.gold, charSpace: 0.8 });
      text('AMOUNT', COL.amount, y, { size: 6.8, style: 'bold', color: C.gold, align: 'right' });
      stroke(C.gold);
      alpha(0.4);
      doc.setLineWidth(0.2);
      doc.line(M, y + 2.2, M + CW, y + 2.2);
      alpha(1);
      y += 6.4;
    }

    function sharedBy(item) {
      if (item.kind === 'tax') return [`Tax allocation: ${TAX_MODES[item.taxMode] || TAX_MODES.equal}`];
      const who = item.who.filter(n => data.people.some(p => p.name === n));
      if (!who.length) return ['Unassigned'];
      if (who.length === data.people.length && who.length > 1) return ['Everyone'];
      return [who.join(', ')];
    }

    function receiptTable() {
      section('Receipt Items', `${data.items.length} line${data.items.length === 1 ? '' : 's'}`, 20);
      tableHead('ITEM');

      let n = 0;
      let zebra = false;
      const products = data.items.filter(i => i.kind !== 'tax' && i.kind !== 'tip');
      const extras = data.items.filter(i => i.kind === 'tax' || i.kind === 'tip');

      const row = (item, number, keep = 0) => {
        // Who: coloured stones followed by names (never colour alone).
        const who = item.kind === 'tax' ? [] : item.who.filter(nm => data.people.some(p => p.name === nm));
        const textX = COL.who + (who.length ? who.length * 2.2 + 1.2 : 0);

        font(9, item.kind === 'product' ? 'normal' : 'bold');
        const nameLines = doc.splitTextToSize(item.name || 'Item', COL.nameW);
        font(7.6, 'normal');
        const whoLines = doc.splitTextToSize(sharedBy(item)[0], COL.whoW - (textX - COL.who));
        const lines = Math.max(nameLines.length, whoLines.length);
        const h = 3.2 + lines * 4.1;

        if (ensure(h + keep)) tableHead('ITEM (CONTINUED)');

        if (zebra) {
          fill([255, 255, 255]);
          alpha(0.035);
          doc.rect(M, y - 3.6, CW, h, 'F');
          alpha(1);
        }
        zebra = !zebra;

        if (number) text(String(number), COL.no, y, { size: 7.6, style: 'bold', color: C.muted });
        nameLines.forEach((line, i) => text(line, COL.name, y + i * 4.1, {
          size: 9, style: item.kind === 'product' ? 'normal' : 'bold', color: C.text
        }));

        who.forEach((nm, i) => {
          const p = data.people.find(pp => pp.name === nm);
          fill(rgb(p.color));
          doc.circle(COL.who + 0.9 + i * 2.2, y - 1.25, 0.8, 'F');
        });

        whoLines.forEach((line, i) => text(line, textX, y + i * 4.1, { size: 7.6, color: item.kind === 'product' ? C.text2 : C.muted }));

        text(money(toCents(item.price)), COL.amount, y, { size: 9, style: 'bold', color: C.text, align: 'right' });
        y += h;
      };

      const TOTAL_H = 15;
      const extrasH = extras.length * 7.3 + 4;

      // The last rows stay on the same page as the total.
      products.forEach((item, i) => row(item, ++n, i === products.length - 1 ? (extras.length ? extrasH : 0) + TOTAL_H : 0));

      if (extras.length) {
        if (ensure(extrasH + TOTAL_H)) tableHead('ITEM (CONTINUED)');
        stroke(C.line);
        doc.setLineWidth(0.2);
        doc.line(M, y - 2.6, M + CW, y - 2.6);
        y += 1.4;
        extras.forEach((item, i) => row(item, 0, i === extras.length - 1 ? TOTAL_H : 0));
      }

      stroke(C.gold);
      alpha(0.5);
      doc.setLineWidth(0.3);
      doc.line(M + CW * 0.5, y - 1.6, M + CW, y - 1.6);
      alpha(1);
      text('Receipt total', COL.who, y + 3.6, { size: 9, style: 'bold', color: C.text2 });
      text(money(result.grandTotalCents), COL.amount, y + 3.8, { size: 11, style: 'bold', color: C.gold, align: 'right' });
      y += 13;
    }


    // ── Individual breakdowns ───────────────────────────────

    function personHeader(person, continued) {
      const color = rgb(person.color);
      const h = 13;

      fill(color);
      alpha(0.14);
      poly(panel(M, y, CW, h, 3), 'F');
      alpha(1);
      fill(color);
      doc.rect(M, y + 3, 1.3, h - 3, 'F');
      gem(M + 8.5, y + h / 2, 9, person.color, { glow: false });

      font(11.5, 'bold');
      let name = person.name;
      const room = CW - 70;
      if (doc.getTextWidth(name) > room) {
        while (name.length > 1 && doc.getTextWidth(`${name}…`) > room) name = name.slice(0, -1);
        name = `${name}…`;
      }
      text(name + (continued ? '  (continued)' : ''), M + 15.5, y + 8.4, { size: 11.5, style: 'bold', color: C.text });

      if (!continued) {
        text(money(result.totals[person.name] || 0), M + CW - 4, y + 8.6, { size: 11.5, style: 'bold', color: C.text, align: 'right' });
      }

      y += h + 5.4;
    }

    function breakdowns() {
      section('Individual Breakdown', 'item shares, tax and final amounts', 40);

      data.people.forEach(person => {
        ensure(13 + 5.4 + 3 * 5 + 16);
        personHeader(person, false);

        const entries = result.breakdown[person.name] || [];
        const products = productsOf(person.name);
        const adjustments = entries.filter(e => (e.kind || itemById.get(e.itemId)?.kind) !== 'product');
        const subtotal = result.productSubtotals?.[person.name] ?? products.reduce((s, e) => s + e.shareCents, 0);

        const line = (label, value, opts = {}) => {
          font(opts.size || 8.8, opts.style || 'normal');
          const lines = doc.splitTextToSize(label, CW - 64);
          const h = 1.4 + lines.length * 4;
          if (ensure(h)) personHeader(person, true);
          lines.forEach((l, i) => text(l, M + 6, y + i * 4, { size: opts.size || 8.8, style: opts.style || 'normal', color: opts.color || C.text2 }));
          if (opts.split) text(opts.split, M + CW - 36, y, { size: 7.2, color: C.muted, align: 'right' });
          text(value, M + CW - 4, y, { size: opts.size || 8.8, style: opts.style || 'normal', color: opts.valueColor || opts.color || C.text, align: 'right' });
          y += h;
        };

        if (!products.length) {
          line('No purchased items', money(0), { color: C.muted });
        } else {
          products.forEach(e => {
            const item = itemById.get(e.itemId);
            const ways = item ? item.who.length : 1;
            line(e.itemName || 'Item', money(e.shareCents), { split: ways > 1 ? `split ${ways} ways` : 'personal' });
          });
        }

        // Subtotal, tax and final amount stay together.
        const summaryH = 1.2 + 5.4 * (1 + adjustments.length) + 1.4 + 5.6 + 6;
        if (y + summaryH > BOTTOM) {
          newPage();
          personHeader(person, true);
        }

        stroke(C.line);
        doc.setLineWidth(0.2);
        doc.line(M + 6, y - 2.4, M + CW - 4, y - 2.4);
        y += 1.2;

        line('Items subtotal', money(subtotal), { style: 'bold', color: C.text });

        adjustments.forEach(e => {
          const kind = e.kind || itemById.get(e.itemId)?.kind;
          const label = kind === 'tax'
            ? `Tax share (${TAX_MODES[itemById.get(e.itemId)?.taxMode] || TAX_MODES.equal})`
            : kind === 'tip' ? 'Tip share' : (e.itemName || 'Adjustment');
          line(label, money(e.shareCents));
        });

        stroke(rgb(person.color));
        alpha(0.6);
        doc.setLineWidth(0.3);
        doc.line(M + CW * 0.55, y - 2.2, M + CW - 4, y - 2.2);
        alpha(1);
        y += 1.4;
        line('Final amount', money(result.totals[person.name] || 0), { size: 10.5, style: 'bold', color: C.text, valueColor: C.gold });
        y += 6;
      });
    }


    // ── Balance Protocol ────────────────────────────────────

    function balanceProtocol() {
      section('The Balance Protocol', null, 58);

      const s = STATUS[status];
      const rows = [
        ['Scanned receipt total', data.hasReceiptTotal ? money(data.receiptTotalCents) : 'Not available (manual entry)'],
        ['Calculated bill total', money(result.grandTotalCents)],
        ['Participant allocations', money(result.allocatedCents)],
        ['Receipt difference', receiptCheck ? money(Math.abs(receiptCheck.differenceCents)) : 'Not applicable'],
        ['Allocation difference', money(Math.abs(result.differenceCents))],
        ['Unassigned items', String(result.unassignedItems.length)]
      ];

      const h = 16 + rows.length * 6.6;
      ensure(h + 4);
      const top = y;

      fill(C.panel);
      alpha(0.9);
      poly(panel(M, top, CW, h, 4), 'F');
      alpha(1);
      stroke(s.color);
      alpha(0.5);
      doc.setLineWidth(0.3);
      poly(panel(M, top, CW, h, 4), 'S');
      alpha(1);

      statusIcon(M + 8, top + 8, 3.2, status, s.color);
      text(s.title, M + 14, top + 9.3, { size: 9, style: 'bold', color: s.color, charSpace: 0.4 });

      // The stones line up only when the bill really balances.
      STONES.forEach((hex, i) => {
        const gx = M + CW - 8 - (5 - i) * 7;
        if (balanced) gem(gx, top + 8, 6.4, hex, { glow: false });
        else {
          stroke(rgb(hex));
          doc.setLineWidth(0.3);
          doc.circle(gx, top + 8, 2, 'S');
        }
      });

      let ry = top + 19;
      rows.forEach(([label, value], i) => {
        if (i % 2 === 0) {
          fill([255, 255, 255]);
          alpha(0.03);
          doc.rect(M + 4, ry - 4.2, CW - 8, 6.6, 'F');
          alpha(1);
        }
        text(label, M + 8, ry, { size: 9, color: C.text2 });
        text(value, M + CW - 8, ry, { size: 9, style: 'bold', color: C.text, align: 'right' });
        ry += 6.6;
      });

      y = top + h + 8;
    }


    // ── Closing signature (only when it fits) ───────────────

    function closing() {
      if (y + 26 > BOTTOM) return;
      const cy = Math.min(BOTTOM - 14, y + 10);
      energyLine(M + 30, W - M - 30, cy - 7, C.gold, 0.4, 0.2);
      STONES.forEach((hex, i) => gem(W / 2 - 17.5 + i * 7, cy, 6, hex));
      text(TAGLINE, W / 2, cy + 10, { size: 9.5, style: 'italic', color: C.goldPale, align: 'center' });
    }


    // ── Compose ─────────────────────────────────────────────

    doc.setProperties({
      title: `Splitfinity - ${data.store} - ${reportName}`,
      subject: 'Expense report',
      creator: 'Splitfinity',
      keywords: 'splitfinity, expense, split'
    });

    background();
    masthead();
    totalPanel();
    individualTotals();

    if (options.receipt) receiptTable();
    if (options.individual) breakdowns();
    if (options.balance) balanceProtocol();

    closing();
    footers();

    return doc;
  }


  return { build };

})();
