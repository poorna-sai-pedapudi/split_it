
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

const DEFAULT_EXPORT_PREFERENCES = { ...exportPreferences };

// The Snap: back to the Detailed Report and default options.
function resetExportPreferences() {
  Object.assign(exportPreferences, DEFAULT_EXPORT_PREFERENCES);
}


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
      taxMode: item.taxMode || null,
      who: [...(item.who || [])]
    })),

    people: people.map(person => ({
      name: person.name,
      color: person.color
    }))
  };
}


// ── Export filename ──────────────────────────────────────────


// The report mode is part of the name, so different reports
// of the same receipt never overwrite each other.
const REPORT_FILE_SUFFIX = {
  quick: 'quick-summary',
  detailed: 'detailed',
  custom: 'custom'
};


function getPDFFileName(data, mode = exportPreferences.mode) {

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

  const suffix = REPORT_FILE_SUFFIX[mode] || REPORT_FILE_SUFFIX.detailed;

  return `${store}-${formattedDate}-${suffix}.pdf`;
}



// ── Generate PDF document ────────────────────────────────────
// The report itself is drawn by PdfReport (js/pdf-report.js),
// the Infinity Edition template.

function createExpensePDF(data) {
  return PdfReport.build(data);
}


// ── Download PDF ─────────────────────────────────────────────

function exportExpensePDF() {

  try {

    const data = getExportData();

    if (!data) return;

    Shell.bifrost();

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

// Returns what happened, for The Snap: 'shared' (the share sheet
// closed after sharing; delivery is not guaranteed), 'downloaded'
// (no share sheet here), 'cancelled', 'failed' or 'invalid'.
async function shareExpensePDF() {

  try {

    const data = getExportData();

    if (!data) return 'invalid';

    // Visual only and synchronous: the share sheet below still
    // opens inside the same tap, as iOS requires.
    Shell.bifrost();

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

      return 'shared';
    }

    // Desktop or unsupported browser fallback.

    doc.save(filename);

    toast(
      'PDF downloaded. Attach it in WhatsApp.',
      'ok2'
    );

    return 'downloaded';

  } catch (error) {

    // User cancelled the share menu.

    if (error.name === 'AbortError') {
      return 'cancelled';
    }

    console.error(error);

    toast(
      'Sharing failed. Use Export PDF instead.',
      'err'
    );

    return 'failed';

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

const REPORT_MODES = [
  ['quick', 'Quick Summary'],
  ['detailed', 'Detailed Report'],
  ['custom', 'Custom Report']
];

const EXPORT_DOC_ICON = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 3v4h4" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>';


// Every reason export is blocked, each with a jump to the section
// that fixes it. Export needs all of them resolved. Also used by
// The Snap to decide whether a report can be shared.
function getExportBlockers(result) {

  const hasReceiptTotal =
    Number.isFinite(storeInfo.total) &&
    storeInfo.total > 0;

  const receiptBalanced = !hasReceiptTotal ||
    validateReceipt(
      toCents(storeInfo.total),
      result.grandTotalCents
    ).isBalanced;

  const blockers = [];

  if (!storeInfo.store.trim()) {
    blockers.push(['Add a store name', 'missionDetails', 'Fix']);
  }

  if (!purchaseDate) {
    blockers.push(['Add a valid purchase date', 'missionDetails', 'Fix']);
  }

  if (!people.length) {
    blockers.push(['Add at least one participant', 'divide', 'Fix']);
  }

  const unassigned = (result.unassignedItems || []).length;

  if (unassigned) {
    blockers.push([
      unassigned === 1 ? '1 item is not assigned to anyone' : `${unassigned} items are not assigned to anyone`,
      'itemsPanel',
      'Fix'
    ]);
  } else if (!result.isBalanced) {
    blockers.push(['Resolve item assignments or the tax allocation', 'balance', 'Review']);
  }

  if (!receiptBalanced) {
    blockers.push(['Items do not match the receipt total', 'balance', 'Review']);
  }

  return blockers;
}


function renderExportControls(result) {

  const heading = `
    <header class="plate-head">
      <h2 class="plate-title">Export &amp; Share</h2>
    </header>
    <div class="bifrost-arch" aria-hidden="true"></div>
  `;

  if (!items.length) {
    return `
      <section class="plate plate--bifrost">
        ${heading}
        <p class="empty-note">Add items and balance the bill to export a PDF.</p>
      </section>
    `;
  }

  const mode = exportPreferences.mode;

  const blockers = getExportBlockers(result);

  const canExport = blockers.length === 0;

  const disabled = canExport ? '' : 'disabled';

  const filename =
    storeInfo.store.trim() && purchaseDate
      ? getPDFFileName({ store: storeInfo.store, purchaseDate })
      : null;

  const toggle = (key, label) => `
    <label class="toggle-row">
      <span>${label}</span>
      <input
        type="checkbox"
        ${exportPreferences[key] ? 'checked' : ''}
        onchange="setExportPreference('${key}', this.checked)"
      >
      <span class="toggle" aria-hidden="true"></span>
    </label>
  `;

  return `
    <section class="plate plate--bifrost">

      ${heading}

      <div class="export-file${filename ? '' : ' is-missing'}">
        ${EXPORT_DOC_ICON}
        <span>${filename ? esc(filename) : 'Add a store name and purchase date'}</span>
      </div>

      <span class="field-label" id="reportFormatLabel">Report format</span>

      <div class="seg seg--report" role="radiogroup" aria-labelledby="reportFormatLabel">
        ${REPORT_MODES.map(([value, label]) => `
          <button
            type="button"
            role="radio"
            aria-checked="${mode === value}"
            class="${mode === value ? 'on' : ''}"
            onclick="setExportMode('${value}')"
          >${label}</button>
        `).join('')}
      </div>

      <p class="report-note">
        ${
          mode === 'quick'
            ? 'Bill total and individual amounts.'
            : mode === 'detailed'
              ? 'Complete receipt and participant breakdowns.'
              : 'Choose additional information to include.'
        }
      </p>

      ${mode === 'custom' ? `
        <div class="report-options">
          <label class="toggle-row is-locked">
            <span>Individual totals</span>
            <input type="checkbox" checked disabled>
            <span class="toggle" aria-hidden="true"></span>
          </label>
          ${toggle('receipt', 'All receipt items')}
          ${toggle('individual', 'Individual item breakdowns')}
          ${toggle('balance', 'Balance Protocol details')}
        </div>
      ` : ''}

      ${!canExport ? `
        <div class="export-warning" role="status">
          <span>Before exporting:</span>
          <ul class="export-blockers">
            ${blockers.map(([text, target, action]) => `
              <li>
                <span>${text}</span>
                <button type="button" class="link-btn" onclick="goTo('${target}', this)">${action}</button>
              </li>
            `).join('')}
          </ul>
        </div>
      ` : ''}

      <div class="export-actions">

        <button
          type="button"
          class="btn btn-primary export-btn"
          onclick="exportExpensePDF()"
          ${disabled}
        >
          Export PDF
          <small>Save to device</small>
        </button>

        <button
          type="button"
          class="btn btn-bifrost export-btn"
          onclick="shareExpensePDF()"
          ${disabled}
        >
          Share PDF
          <small>WhatsApp and more</small>
        </button>

      </div>

      <button
        type="button"
        class="btn btn-ghost export-splitwise"
        onclick="openSplitwise()"
        ${disabled}
      >
        Open in Splitwise ↗
      </button>

    </section>
  `;
}
