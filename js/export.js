
// ============================================================
// SPLITFINITY — PDF EXPORT & SHARING ENGINE
// Perfectly balanced, as all bills should be.
// ============================================================

'use strict';


// ── Export preferences ────────────────────────────────────────

const exportPreferences = {
  mode: 'detailed',
  receipt: true,
  individual: true,
  balance: false
};


function setExportMode(mode) {

  if (!['quick', 'detailed', 'custom'].includes(mode)) {
    return;
  }

  exportPreferences.mode = mode;

  renderSummary();
}


function setExportPreference(key, value) {

  if (['receipt', 'individual', 'balance'].includes(key)) {
    exportPreferences[key] = Boolean(value);
  }
}


function getReportOptions() {

  const mode = exportPreferences.mode;

  if (mode === 'quick') {

    return {
      receipt: false,
      individual: false,
      balance: false
    };

  }

  if (mode === 'detailed') {

    return {
      receipt: true,
      individual: true,
      balance: true
    };

  }

  return {
    receipt: exportPreferences.receipt,
    individual: exportPreferences.individual,
    balance: exportPreferences.balance
  };
}


// ── Validate bill before exporting ────────────────────────────

function getExportData() {

  if (!storeInfo.store.trim()) {
    toast('Enter the store name first', 'err');
    return null;
  }

  if (!purchaseDate) {
    toast('Enter a valid purchase date', 'err');
    return null;
  }
  
  
  if (!items.length) {
    toast('Add items before exporting', 'err');
    return null;
  }

  if (!people.length) {
    toast('Add participants before exporting', 'err');
    return null;
  }

  const result = calculateBill(items, people);

  if (!result.isBalanced) {
    toast('Resolve unassigned expenses first', 'err');
    return null;
  }

  const hasReceiptTotal =
    Number.isFinite(storeInfo.total) &&
    storeInfo.total > 0;

  const receiptTotalCents = hasReceiptTotal
    ? toCents(storeInfo.total)
    : null;

  if (hasReceiptTotal) {

    const validation = validateReceipt(
      receiptTotalCents,
      result.grandTotalCents
    );

    if (!validation.isBalanced) {

      toast(
        'Resolve receipt differences before exporting',
        'err'
      );

      return null;
    }

  }

  return {
    result,
    receiptTotalCents,
    hasReceiptTotal,
    store: storeInfo.store || 'Manual Expense',
    date: new Date(),
    purchaseDate: purchaseDate,
    mode: exportPreferences.mode,
    options: getReportOptions(),

    items: items.map(item => ({
      id: item.id,
      name: item.name,
      price: item.price,
      kind: item.kind || 'product',
      who: [...(item.who || [])]
    })),

    people: people.map(person => ({
      name: person.name,
      color: person.color
    }))
  };
}


// ── Export filename ──────────────────────────────────────────


function getPDFFileName(data) {

  const store = data.store
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60)
    .replace(/-+$/g, '') || 'receipt';

  const [year, month, day] =
    data.purchaseDate.split('-');

  const months = [
    'jan', 'feb', 'mar',
    'apr', 'may', 'jun',
    'jul', 'aug', 'sep',
    'oct', 'nov', 'dec'
  ];

  const formattedDate =
    `${Number(day)}${months[Number(month) - 1]}${year}`;

  return `${store}-${formattedDate}.pdf`;
}



// ── Generate PDF document ────────────────────────────────────

function createExpensePDF(data) {

  if (!window.jspdf?.jsPDF) {
    throw new Error('PDF library could not be loaded');
  }

  const { jsPDF } = window.jspdf;

  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true
  });

  const { result, options } = data;

  const pageWidth = 210;
  const pageHeight = 297;

  const margin = 16;
  const contentWidth = pageWidth - margin * 2;

  let y = 0;

  const colors = {
    dark: [18, 20, 31],
    gold: [201, 165, 92],
    text: [30, 34, 44],
    muted: [105, 111, 125],
    green: [35, 121, 74],
    border: [221, 225, 232],
    surface: [244, 245, 248]
  };

  const stones = [
    [73, 155, 255],
    [255, 216, 75],
    [255, 81, 81],
    [183, 106, 255],
    [65, 229, 138],
    [255, 150, 61]
  ];


  function money(cents) {
    return formatMoney(cents, 'USD');
  }


  // Draw Splitfinity branded header.

  function drawHeader() {

    doc.setFillColor(...colors.dark);

    doc.rect(
      0, 0, pageWidth, 35, 'F'
    );

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(24);
    doc.setTextColor(...colors.gold);

    doc.text('Splitfinity', margin, 13);

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(210, 214, 225);

    doc.text(
      'Perfectly balanced, as all bills should be.',
      margin,
      20
    );

    // Six original gemstone graphics.

    stones.forEach((color, index) => {

      const x = margin + index * 8;

      doc.setFillColor(...color);

      doc.triangle(
        x, 26,
        x + 3, 23,
        x + 6, 26,
        'F'
      );

      doc.triangle(
        x, 26,
        x + 6, 26,
        x + 3, 30,
        'F'
      );

    });

    y = 45;
  }


  // Automatically create new pages.

  function ensureSpace(height) {

    if (y + height > pageHeight - 20) {

      doc.addPage();

      drawHeader();
    }

  }


  // Draw a section heading.

  function sectionTitle(title) {

    ensureSpace(23);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(...colors.text);

    doc.text(title, margin, y);

    y += 3;

    doc.setDrawColor(...colors.border);

    doc.line(
      margin,
      y,
      pageWidth - margin,
      y
    );

    y += 7;
  }


  // Draw text that wraps across lines and pages.

  function wrappedText(text, size = 10, bold = false) {

    doc.setFont(
      'helvetica',
      bold ? 'bold' : 'normal'
    );

    doc.setFontSize(size);

    const lines = doc.splitTextToSize(
      String(text),
      contentWidth
    );

    const lineHeight = size * 0.45 + 1;

    lines.forEach(line => {

      ensureSpace(lineHeight + 3);

      doc.setFont(
        'helvetica',
        bold ? 'bold' : 'normal'
      );

      doc.setFontSize(size);
      doc.setTextColor(...colors.text);

      doc.text(line, margin, y);

      y += lineHeight;
    });

  }


  // Draw a monetary expense row.

  function expenseRow(label, value, bold = false) {

    doc.setFont(
      'helvetica',
      bold ? 'bold' : 'normal'
    );

    doc.setFontSize(10);

    const lines = doc.splitTextToSize(
      String(label),
      contentWidth - 48
    );

    lines.forEach((line, index) => {

      ensureSpace(7);

      doc.setFont(
        'helvetica',
        bold ? 'bold' : 'normal'
      );

      doc.setFontSize(10);
      doc.setTextColor(...colors.text);

      doc.text(line, margin, y);

      if (index === 0) {

        doc.text(
          String(value),
          pageWidth - margin,
          y,
          { align: 'right' }
        );

      }

      y += 6;
    });

  }


  // ── Start document ─────────────────────────────────────────

  drawHeader();

  doc.setProperties({
    title: `Splitfinity - ${data.store}`,
    subject: 'Expense breakdown',
    creator: 'Splitfinity'
  });

  wrappedText(data.store, 17, true);

  const reportName = {
    quick: 'Quick Summary',
    detailed: 'Detailed Report',
    custom: 'Custom Report'
  }[data.mode];

  wrappedText(reportName, 10);

  wrappedText(
    `Purchase date: ${formatPurchaseDate(data.purchaseDate)}`,
    10
  );

  const productCount = data.items.filter(
    item => item.kind === 'product'
  ).length;

  wrappedText(
    `${data.people.length} participants | ${productCount} items`,
    10
  );

  y += 6;


  // ── Main total card ────────────────────────────────────────

  ensureSpace(38);

  doc.setFillColor(...colors.surface);

  doc.roundedRect(
    margin,
    y,
    contentWidth,
    29,
    3,
    3,
    'F'
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...colors.muted);

  doc.text(
    'TOTAL BILL',
    margin + 5,
    y + 7
  );

  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.setTextColor(...colors.text);

  doc.text(
    money(result.grandTotalCents),
    margin + 5,
    y + 18
  );

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.setTextColor(...colors.green);

  doc.text(
    data.hasReceiptTotal
      ? 'Receipt totals reconciled'
      : 'Allocations balanced - no receipt verification',
    margin + 5,
    y + 25
  );

  y += 40;


  // ── Individual totals: always included ─────────────────────

  sectionTitle('Individual Totals');

  data.people.forEach(person => {

    expenseRow(
      person.name,
      money(result.totals[person.name]),
      true
    );

  });

  y += 2;

  expenseRow(
    'Total allocated',
    money(result.allocatedCents),
    true
  );

  y += 9;


  // ── Optional complete receipt ──────────────────────────────

  if (options.receipt) {

    sectionTitle('All Receipt Items');

    data.items.forEach(item => {

      expenseRow(
        item.name,
        money(toCents(item.price))
      );

    });

    y += 2;

    expenseRow(
      'Receipt items total',
      money(result.grandTotalCents),
      true
    );

    y += 9;
  }


  // ── Optional individual item breakdown ─────────────────────


if (options.individual) {

  sectionTitle('Individual Item Breakdown');

  const itemKinds = new Map(
    data.items.map(item => [
      item.id,
      item.kind
    ])
  );

  data.people.forEach(person => {

    ensureSpace(30);

    const breakdown =
      result.breakdown[person.name] || [];

    const products = breakdown.filter(
      item => itemKinds.get(item.itemId) === 'product'
    );

    const adjustments = breakdown.filter(
      item => itemKinds.get(item.itemId) !== 'product'
    );

    const subtotalCents = products.reduce(
      (sum, item) => sum + item.shareCents,
      0
    );

    const itemLabel =
      products.length === 1 ? 'item' : 'items';

    expenseRow(
      `${person.name} (${products.length} ${itemLabel})`,
      money(result.totals[person.name]),
      true
    );

    if (!products.length) {

      expenseRow(
        'No purchased items',
        money(0)
      );

    } else {

      products.forEach(item => {

        expenseRow(
          item.itemName,
          money(item.shareCents)
        );

      });

    }

    y += 2;

    expenseRow(
      'Items subtotal',
      money(subtotalCents)
    );

    adjustments.forEach(item => {

      const kind = itemKinds.get(item.itemId);

      const label =
        kind === 'tax'
          ? 'Tax share'
          : kind === 'tip'
            ? 'Tip share'
            : item.itemName;

      expenseRow(
        label,
        money(item.shareCents)
      );

    });

    expenseRow(
      'Total amount',
      money(result.totals[person.name]),
      true
    );

    y += 9;

  });

}



  // ── Optional Balance Protocol details ───────────────────────

  if (options.balance) {

    sectionTitle('The Balance Protocol');

    expenseRow(
      'Original receipt total',
      data.hasReceiptTotal
        ? money(data.receiptTotalCents)
        : 'Not available'
    );

    expenseRow(
      'Calculated bill total',
      money(result.grandTotalCents)
    );

    expenseRow(
      'Participant allocations',
      money(result.allocatedCents)
    );

    expenseRow(
      'Receipt difference',
      data.hasReceiptTotal
        ? money(0)
        : 'N/A'
    );

    expenseRow(
      'Allocation difference',
      money(result.differenceCents)
    );

    expenseRow(
      'Unassigned items',
      String(result.unassignedItems.length)
    );

    y += 8;
  }


  // ── Add page footers ────────────────────────────────────────

  const pageCount = doc.getNumberOfPages();

  for (let page = 1; page <= pageCount; page++) {

    doc.setPage(page);

    doc.setDrawColor(...colors.border);

    doc.line(
      margin,
      pageHeight - 15,
      pageWidth - margin,
      pageHeight - 15
    );

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    doc.setTextColor(...colors.muted);

    doc.text(
      'Generated by Splitfinity',
      margin,
      pageHeight - 9
    );

    doc.text(
      `Page ${page} of ${pageCount}`,
      pageWidth - margin,
      pageHeight - 9,
      { align: 'right' }
    );

  }

  return doc;
}


// ── Download PDF ─────────────────────────────────────────────

function exportExpensePDF() {

  try {

    const data = getExportData();

    if (!data) return;

    const doc = createExpensePDF(data);

    doc.save(getPDFFileName(data));

    toast('PDF download started', 'ok2');

  } catch (error) {

    console.error(error);

    toast(
      `PDF export failed: ${error.message}`,
      'err'
    );

  }

}


// ── Share actual PDF file ─────────────────────────────────────

async function shareExpensePDF() {

  try {

    const data = getExportData();

    if (!data) return;

    const doc = createExpensePDF(data);

    const filename = getPDFFileName(data);

    const blob = doc.output('blob');

    const file = new File(
      [blob],
      filename,
      { type: 'application/pdf' }
    );

    // Open native share sheet when file sharing is supported.

    if (
      typeof navigator.share === 'function' &&
      typeof navigator.canShare === 'function' &&
      navigator.canShare({ files: [file] })
    ) {

      await navigator.share({
        files: [file],
        title: 'Splitfinity Expense Report'
      });

      return;
    }

    // Desktop or unsupported browser fallback.

    doc.save(filename);

    toast(
      'PDF downloaded. Attach it in WhatsApp.',
      'ok2'
    );

  } catch (error) {

    // User cancelled the share menu.

    if (error.name === 'AbortError') {
      return;
    }

    console.error(error);

    toast(
      'Sharing failed. Use Export PDF instead.',
      'err'
    );

  }

}


// ── Open Splitwise ───────────────────────────────────────────

function openSplitwise() {

  try {

    const data = getExportData();

    if (!data) return;

    window.open(
      'https://secure.splitwise.com/',
      '_blank',
      'noopener,noreferrer'
    );

  } catch (error) {

    console.error(error);

    toast('Unable to open Splitwise', 'err');
  }

}


// ── Render export preferences ────────────────────────────────

function renderExportControls(result) {

  if (!items.length) {
    return '';
  }

  const mode = exportPreferences.mode;

  const hasReceiptTotal =
    Number.isFinite(storeInfo.total) &&
    storeInfo.total > 0;

  const receiptBalanced = !hasReceiptTotal ||
    validateReceipt(
      toCents(storeInfo.total),
      result.grandTotalCents
    ).isBalanced;

  const canExport =
    people.length > 0 &&
    result.isBalanced &&
    receiptBalanced;

  const disabled = canExport ? '' : 'disabled';

  return `
    <section class="pdf-export-panel">

      <div class="pdf-export-heading">
        EXPORT &amp; SHARE
      </div>

      <label class="pdf-export-label" for="pdfReportMode">
        Report format
      </label>

      <select
        id="pdfReportMode"
        class="pdf-report-select"
        onchange="setExportMode(this.value)"
      >
        <option value="quick"
          ${mode === 'quick' ? 'selected' : ''}>
          Quick Summary
        </option>

        <option value="detailed"
          ${mode === 'detailed' ? 'selected' : ''}>
          Detailed Report
        </option>

        <option value="custom"
          ${mode === 'custom' ? 'selected' : ''}>
          Custom Report
        </option>
      </select>

      <p class="pdf-report-description">

        ${
          mode === 'quick'
            ? 'Bill total and individual amounts.'
            : mode === 'detailed'
              ? 'Complete receipt and participant breakdowns.'
              : 'Choose additional information to include.'
        }

      </p>

      ${mode === 'custom' ? `

        <div class="pdf-custom-options">

          <label>
            <input type="checkbox" checked disabled>
            Individual totals
          </label>

          <label>
            <input
              type="checkbox"
              ${exportPreferences.receipt ? 'checked' : ''}
              onchange="setExportPreference('receipt', this.checked)"
            >
            All receipt items
          </label>

          <label>
            <input
              type="checkbox"
              ${exportPreferences.individual ? 'checked' : ''}
              onchange="setExportPreference('individual', this.checked)"
            >
            Individual item breakdowns
          </label>

          <label>
            <input
              type="checkbox"
              ${exportPreferences.balance ? 'checked' : ''}
              onchange="setExportPreference('balance', this.checked)"
            >
            Balance Protocol details
          </label>

        </div>

      ` : ''}

      ${!canExport ? `

        <div class="pdf-export-warning">
          Resolve balance or assignment issues before exporting.
        </div>

      ` : ''}

      <div class="pdf-action-grid">

        <button
          type="button"
          class="pdf-action-btn pdf-download-btn"
          onclick="exportExpensePDF()"
          ${disabled}
        >
          <span class="pdf-action-icon">↓</span>
          Export PDF
          <small>Save to device</small>
        </button>

        <button
          type="button"
          class="pdf-action-btn pdf-share-btn"
          onclick="shareExpensePDF()"
          ${disabled}
        >
          <span class="pdf-action-icon">↗</span>
          Share PDF
          <small>WhatsApp and more</small>
        </button>

      </div>

      <button
        type="button"
        class="pdf-splitwise-btn"
        onclick="openSplitwise()"
        ${disabled}
      >
        Open in Splitwise ↗
      </button>

    </section>
  `;
}
