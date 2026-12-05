
// ============================================================
// SPLITFINITY — APPLICATION
// State, receipt scanning, participants, items, tax allocation,
// the Balance Protocol and the expense summary.
// Money is calculated by calculations.js in integer cents.
// ============================================================


// ── State ──────────────────────────────────────────────────────
let uploads = [];
let uploadMode = 'none';

let people = [
  { name: 'Divya', color: '#FFD84B' },
  { name: 'Harish', color: '#41E58A' },
  { name: 'Mouli', color: '#FF5151' },
  { name: 'Nitheesh', color: '#499BFF' }
];

// The starting squad, kept so The Snap can restore it exactly.
const DEFAULT_PEOPLE = people.map(p => ({ ...p }));

let items = [];
let nextId = 0;

let storeInfo = {
  store: '',
  tax: 0,
  discount: 0,
  tip: 0,
  total: 0
};

let purchaseDate = '';
let manualStoreName = false;

const COLORS = [
  '#FF963D', // Orange
  '#499BFF', // Blue
  '#41E58A', // Green
  '#FFD84B', // Yellow
  '#B76AFF', // Purple
  '#FF5151', // Red

  // Additional participants
  '#22D3EE',
  '#F472B6'
];


// ── Interface state (visual only) ──────────────────────────────
let justAddedPerson = null;
let freshItemIds = new Set();
let assembleNextRender = false;
let scanTicker = 0;

// True while a scan request is in flight. Uploads, clearing and
// scanning are locked until it settles, so one request at a time.
let scanning = false;

let lastBalanceStatus = 'idle';
let pendingIgnition = false;

// Incremented by The Snap. Anything asynchronous that started
// for an earlier expense (a scan, a departing participant)
// checks it and never writes into the new, empty one.
let expenseEpoch = 0;


// ── Helpers ────────────────────────────────────────────────────

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function byId(id) {
  return document.getElementById(id);
}

function getItem(id) {
  return items.find(x => x.id === id);
}

function toast(msg, type = '') {
  const el = byId('toast');

  el.textContent = msg;
  el.className = `toast ${type} show`;

  clearTimeout(el._t);

  el._t = setTimeout(() => {
    el.className = 'toast';
  }, 3200);
}

// Participant colour variables for chips, cards and bars.
function personVars(person) {
  const c = person.color;
  return `--pc:${c};--pc-soft:${c}29;--pc-line:${c}73;--pc-glow:${c}2e`;
}

const ICONS = {
  trash: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M5 7h14M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  plus: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 5v14M5 12h14" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>',
  pdf: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h8l4 4v14H6z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M14 3v4h4M9 13h6M9 17h4" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  receipt: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 3h12v18l-2-1.4-2 1.4-2-1.4-2 1.4-2-1.4L6 21z" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linejoin="round"/><path d="M9 8h6M9 12h6M9 16h3" stroke="currentColor" stroke-width="1.6" stroke-linecap="round"/></svg>',
  chevron: '<svg class="chevron" viewBox="0 0 24 24" aria-hidden="true"><path d="M6 9l6 6 6-6" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round"/></svg>',
  infinity: '<svg viewBox="0 0 48 24" aria-hidden="true"><path d="M24 12c-4-5.4-8-8-12-8a8 8 0 0 0 0 16c4 0 8-2.6 12-8zm0 0c4 5.4 8 8 12 8a8 8 0 0 0 0-16c-4 0-8 2.6-12 8z" fill="none" stroke="currentColor" stroke-width="3.2" stroke-linecap="round"/></svg>'
};



// ============================================================
// SPLITFINITY — PURCHASE DETAILS
// ============================================================

function parsePurchaseDate(value) {

  const match = String(value).match(
    /^(\d{2})\/(\d{2})\/(\d{4})$/
  );

  if (!match) return null;

  const month = Number(match[1]);
  const day = Number(match[2]);
  const year = Number(match[3]);

  if (year < 1000 || year > 9999) {
    return null;
  }

  const date = new Date(
    Date.UTC(year, month - 1, day)
  );

  if (
    date.getUTCFullYear() !== year ||
    date.getUTCMonth() !== month - 1 ||
    date.getUTCDate() !== day
  ) {
    return null;
  }

  return `${match[3]}-${match[1]}-${match[2]}`;
}


function formatPurchaseDate(isoDate) {

  if (!isoDate) return '';

  const [year, month, day] = isoDate.split('-');

  return `${month}/${day}/${year}`;
}


function initializePurchaseDetails() {

  const today = new Date();

  const year = today.getFullYear();

  const month = String(
    today.getMonth() + 1
  ).padStart(2, '0');

  const day = String(
    today.getDate()
  ).padStart(2, '0');

  selectPurchaseDate(
    `${year}-${month}-${day}`
  );
}


function updateStoreName(value) {

  manualStoreName = value.trim().length > 0;

  storeInfo.store = value.trim();

  updateFilenamePreview();

  renderStoreStrip();
  renderSummary();
}


function updatePurchaseDate(value) {

  const error = byId('purchaseDateError');
  const calendar = byId('purchaseCalendar');

  const parsedDate = parsePurchaseDate(value);

  if (!parsedDate) {

    purchaseDate = '';
    calendar.value = '';

    error.textContent = value.length
      ? 'Enter a valid date in MM/DD/YYYY format.'
      : 'Purchase date is required.';

  } else {

    purchaseDate = parsedDate;

    calendar.value = parsedDate;

    error.textContent = '';
  }

  updateFilenamePreview();

  renderSummary();
}


function selectPurchaseDate(value) {

  byId('purchaseDateInput').value = formatPurchaseDate(value);

  updatePurchaseDate(
    formatPurchaseDate(value)
  );
}


function updateFilenamePreview() {

  const preview = byId('pdfFilenamePreview');

  if (!storeInfo.store.trim() || !purchaseDate) {

    preview.textContent =
      'Enter store name and purchase date';

    return;
  }

  preview.textContent = getPDFFileName({
    store: storeInfo.store,
    purchaseDate: purchaseDate
  });
}


// ── File handling ──────────────────────────────────────────────

function openPicker() {
  if (scanning) return;
  byId('fileInput').click();
}

function openCamera() {
  if (scanning) return;
  byId('cameraInput').click();
}


// Formats the scanner accepts. Some browsers (notably desktop
// Chrome with iPhone HEIC photos) report an empty type, so the
// file extension is used as a fallback.
const UPLOAD_TYPES_BY_EXT = {
  jpg: 'image/jpeg',
  jpeg: 'image/jpeg',
  png: 'image/png',
  webp: 'image/webp',
  heic: 'image/heic',
  heif: 'image/heif',
  pdf: 'application/pdf'
};

const UPLOAD_TYPES = new Set(Object.values(UPLOAD_TYPES_BY_EXT));

function resolveUploadType(file) {
  let type = (file.type || '').toLowerCase();

  if (type === 'image/jpg' || type === 'image/pjpeg') type = 'image/jpeg';
  if (type === 'image/heic-sequence') type = 'image/heic';
  if (type === 'image/heif-sequence') type = 'image/heif';

  if (UPLOAD_TYPES.has(type)) return type;

  const ext = String(file.name || '').split('.').pop().toLowerCase();

  return UPLOAD_TYPES_BY_EXT[ext] || '';
}

['fileInput', 'cameraInput'].forEach(id => {
  byId(id).addEventListener('change', async e => {
    await addFiles(Array.from(e.target.files || []));
    e.target.value = '';
  });
});

const dz = byId('dropZone');

dz.addEventListener('dragover', e => {
  e.preventDefault();
  dz.classList.add('drag');
});

dz.addEventListener('dragleave', () => {
  dz.classList.remove('drag');
});

dz.addEventListener('drop', async e => {
  e.preventDefault();
  dz.classList.remove('drag');

  await addFiles(
    Array.from(e.dataTransfer.files)
  );
});

async function toDataURL(file) {
  return new Promise(res => {
    const r = new FileReader();

    r.onload = () => res(r.result);

    r.readAsDataURL(file);
  });
}

async function addFiles(files) {
  if (scanning) {
    toast('Please wait for the current scan to finish', 'err');
    return;
  }

  const typed = files.map(f => ({ file: f, type: resolveUploadType(f) }));
  const rejected = typed.filter(t => !t.type);

  if (rejected.length) {
    toast(
      `${rejected.length === 1 ? `"${rejected[0].file.name}" is` : `${rejected.length} files are`} not supported. Use JPG, PNG, WEBP, HEIC or PDF.`,
      'err'
    );
  }

  const pdfs = typed
    .filter(t => t.type === 'application/pdf')
    .map(t => t.file);

  const imgs = typed
    .filter(t => t.type && t.type !== 'application/pdf');

  if (pdfs.length && imgs.length) {
    toast('Upload images OR one PDF, not both', 'err');
    return;
  }

  if (pdfs.length) {
    if (pdfs.length > 1) {
      toast('Only one PDF allowed', 'err');
      return;
    }

    if (uploadMode === 'images' && uploads.length) {
      toast('Clear images before adding a PDF', 'err');
      return;
    }

    const f = pdfs[0];
    const dataUrl = await toDataURL(f);

    uploads = [
      {
        name: f.name,
        b64: dataUrl.split(',')[1],
        type: 'application/pdf',
        dataUrl,
        size: f.size || 0
      }
    ];

    uploadMode = 'pdf';

    renderUploads();
    return;
  }

  if (imgs.length) {
    if (uploadMode === 'pdf' && uploads.length) {
      toast('Clear PDF before adding images', 'err');
      return;
    }

    uploadMode = 'images';

    for (const { file: f, type } of imgs) {
      const dataUrl = await toDataURL(f);

      uploads.push({
        name: f.name,
        b64: dataUrl.split(',')[1],
        type,
        dataUrl,
        size: f.size || 0,
        // Original kept for js/receipt-image.js (never modified).
        file: f
      });
    }

    renderUploads();
  }
}

function clearUploads() {
  if (scanning) return;

  uploads = [];
  uploadMode = 'none';

  renderUploads();
}

function removeUpload(i) {
  if (scanning) return;

  uploads.splice(i, 1);

  if (!uploads.length) {
    uploadMode = 'none';
  }

  renderUploads();
}

function renderUploads() {
  const has = uploads.length > 0;

  byId('scanBtn').disabled = !has || scanning;
  byId('clearBtn').disabled = !has || scanning;

  TheSnap.sync();
  byId('dropZone').setAttribute('aria-busy', scanning ? 'true' : 'false');

  byId('queueMeta').textContent =
    !has
      ? ''
      : uploadMode === 'pdf'
        ? '1 PDF queued'
        : `${uploads.length} image(s) queued`;

  const list = byId('fileList');
  const empty = byId('scanEmpty');

  if (!has) {
    list.hidden = true;
    list.innerHTML = '';
    empty.hidden = false;
    return;
  }

  empty.hidden = true;
  list.hidden = false;

  list.innerHTML = uploads.map((u, i) => {
    const isPdf = u.type === 'application/pdf';
    const isHeic = u.type === 'image/heic' || u.type === 'image/heif';

    // Browsers without HEIC decoding cannot preview the photo;
    // it still uploads, and a receipt icon stands in for it.
    return `
      <div class="file-tile">
        <div class="file-thumb">
          ${isPdf
            ? ICONS.pdf
            : `<img src="${u.dataUrl}" alt="" onerror="this.parentNode.classList.add('no-preview')"><span class="thumb-fallback">${ICONS.receipt}</span>`}
        </div>
        <span class="file-name">${esc(u.name)}</span>
        <span class="file-size">${isPdf ? 'PDF' : isHeic ? 'HEIC' : 'IMG'} · ${(u.size / 1024).toFixed(0)} KB</span>
        <button type="button" class="file-rm" aria-label="Remove ${esc(u.name)}" onclick="removeUpload(${i})"${scanning ? ' disabled' : ''}></button>
      </div>
    `;
  }).join('') + (
    uploadMode === 'images'
      ? `<button type="button" class="file-add" onclick="openPicker()"${scanning ? ' disabled' : ''}>${ICONS.plus}<span>Add page</span></button>`
      : ''
  );
}


// ── Receipt scanning ───────────────────────────────────────────

const SCAN_OFFLINE =
  'No internet connection. AI scanning needs a connection, but you can still add items manually below.';

const SCAN_PHASES = [
  'Reading the receipt…',
  'Detecting items and prices…',
  'Checking tax, tip and totals…',
  'Assembling the resources…'
];

async function scanReceipt() {
  // One request at a time: a second tap is ignored.
  if (scanning) return;

  if (!uploads.length) {
    toast('Add a receipt first', 'err');
    return;
  }

  scanning = true;
  renderUploads();

  const epoch = expenseEpoch;

  const btn = byId('scanBtn');
  const label = btn.querySelector('.btn-scan-label');
  const st = byId('scanSt');
  const portal = byId('dropZone');

  btn.disabled = true;
  btn.classList.add('is-busy');
  label.textContent = 'Scanning…';

  portal.classList.remove('scan-done', 'scan-fail');
  portal.classList.add('is-scanning');

  // Status text follows the real request and stops with it.
  let phase = 0;

  st.className = 'scan-st';
  st.innerHTML = `<span class="scan-progress">${SCAN_PHASES[0]}</span>`;

  clearInterval(scanTicker);

  // While photos are being prepared the status stays on that.
  let preparing = false;

  scanTicker = setInterval(() => {
    if (preparing) return;
    phase = Math.min(phase + 1, SCAN_PHASES.length - 1);
    const progress = st.querySelector('.scan-progress');
    if (progress) progress.textContent = SCAN_PHASES[phase];
  }, 1800);

  try {
    let endpoint;
    let payload;

    // Large photos are sent as smaller copies (js/receipt-image.js);
    // small photos and PDFs go exactly as uploaded.
    const send = await ReceiptImage.prepare(uploads, () => {
      preparing = true;
      const progress = st.querySelector('.scan-progress');
      if (progress) progress.textContent = 'Preparing photos…';
    });

    if (preparing) {
      preparing = false;
      const progress = st.querySelector('.scan-progress');
      if (progress) progress.textContent = SCAN_PHASES[phase];
    }

    if (
      uploadMode === 'images' &&
      uploads.length > 1
    ) {
      endpoint = '/parse_multi';

      payload = {
        images: send.map(u => ({
          image_b64: u.b64,
          media_type: u.type
        }))
      };

    } else {
      endpoint = '/parse';

      payload = {
        image_b64: send[0].b64,
        media_type: send[0].type
      };
    }

    // AI scanning needs the internet; manual splitting does not.
    if (navigator.onLine === false) {
      throw new Error(SCAN_OFFLINE);
    }

    let res;

    try {
      res = await fetch(endpoint, {
        method: 'POST',

        headers: {
          'Content-Type': 'application/json'
        },

        body: JSON.stringify(payload)
      });
    } catch (networkError) {
      throw new Error(SCAN_OFFLINE);
    }

    const json = await res.json().catch(() => ({}));

    // The expense was cleared while this scan was running.
    if (epoch !== expenseEpoch) return;

    if (res.status === 401 && IS_WORKER_BUILD) {
      // Signed out or session ended: offer the sign-in page.
      sessionEndedNotice();
    }

    if (!res.ok) {
      throw new Error(
        json.error || `Server error ${res.status}`
      );
    }

    const data = json.data;

    storeInfo = {
      store: manualStoreName
        ? storeInfo.store
        : (data.store || ''),
      tax: data.tax || 0,
      discount: data.discount || 0,
      tip: data.tip || 0,
      total: data.total || 0
    };

    items = (data.items || []).map(it => ({
      id: nextId++,
      name: it.name || 'Item',
      kind: 'product',
      price: Number(it.price) || 0,
      qty: Math.max(1, parseInt(it.qty) || 1),
      who: people.map(p => p.name),
      lastWho: null,
      splitChild: false
    }));

    // Add tax as a regular assignable item.

    if (data.tax && data.tax > 0) {
      items.push({
        id: nextId++,
        name: 'Tax',
        kind: 'tax',
        taxMode: 'equal',
        customTaxShares: null,
        price: Number(data.tax),
        qty: 1,
        who: people.map(p => p.name),
        lastWho: null,
        splitChild: false
      });
    }

    // Add tip as a regular assignable item.

    if (data.tip && data.tip > 0) {
      items.push({
        id: nextId++,
        name: 'Tip',
        kind: 'tip',
        price: Number(data.tip),
        qty: 1,
        who: people.map(p => p.name),
        lastWho: null,
        splitChild: false
      });
    }

    byId('storeNameInput').value = storeInfo.store;

    updateFilenamePreview();

    assembleNextRender = true;

    renderStoreStrip();
    renderItems();

    const productCount = items.filter(
      it => (it.kind || 'product') === 'product'
    ).length;

    st.className = 'scan-st';
    st.innerHTML = `
      <div class="scan-result">
        <div>
          <strong>${productCount} item${productCount === 1 ? '' : 's'} found</strong>
          <span>${storeInfo.total
            ? `Receipt total ${formatMoney(toCents(storeInfo.total))}`
            : 'No receipt total detected'}</span>
        </div>
        <button type="button" class="btn btn-ghost" onclick="goTo('divide', this)">Divide →</button>
      </div>
    `;

    Shell.restart(portal, 'scan-done');

    toast(
      'Receipt acquired. The resources are ready to divide.',
      'ok2'
    );

  } catch (e) {
    if (epoch !== expenseEpoch) return;

    st.textContent = `✕ ${e.message}`;
    st.className = 'scan-st err';

    Shell.restart(portal, 'scan-fail');

    toast(e.message, 'err');

  } finally {
    clearInterval(scanTicker);

    portal.classList.remove('is-scanning');

    scanning = false;

    btn.classList.remove('is-busy');
    label.textContent = 'Scan receipt';

    // Restores the scan, clear, remove and add-page controls.
    renderUploads();
  }
}


// ── Store information ──────────────────────────────────────────

function renderStoreStrip() {
  const el = byId('storeStrip');
  const s = storeInfo;

  if (!s.store && !s.total) {
    el.hidden = true;
    el.innerHTML = '';
    return;
  }

  const parts = [];

  if (s.store) parts.push(['Store', esc(s.store), '']);
  if (s.total) parts.push(['Receipt total', `$${s.total.toFixed(2)}`, '']);
  if (s.tax) parts.push(['Tax', `$${s.tax.toFixed(2)}`, '']);
  if (s.discount) parts.push(['Saved', `$${s.discount.toFixed(2)}`, 'hud-stat--good']);
  if (s.tip) parts.push(['Tip', `$${s.tip.toFixed(2)}`, '']);

  el.innerHTML = parts.map(([label, value, cls]) => `
    <div class="hud-stat ${cls}">
      <span>${label}</span>
      <strong>${value}</strong>
    </div>
  `).join('');

  el.hidden = false;
}


// ── Participants ───────────────────────────────────────────────

function addPerson() {

  const inp = byId('personInput');

  const name = inp.value.trim();

  if (!name) return;

  // Prevent duplicate participants.

  if (
    people.some(
      p => p.name.toLowerCase() === name.toLowerCase()
    )
  ) {

    toast('This participant is already in the squad', 'err');

    return;

  }

  // Identify colors already assigned.

  const usedColors = new Set(
    people.map(p => p.color)
  );

  // Preserve preferred colors for our regular participants.

  const preferredColors = {
    divya: '#FFD84B',
    harish: '#41E58A',
    mouli: '#FF5151',
    nitheesh: '#499BFF',
    subham: '#B76AFF',
    syed: '#FF963D'
  };

  const key = name.toLowerCase();

  const preferred = Object.prototype.hasOwnProperty.call(
    preferredColors,
    key
  )
    ? preferredColors[key]
    : null;

  const color =
    (preferred && !usedColors.has(preferred)
      ? preferred
      : null)
    || COLORS.find(c => !usedColors.has(c))
    || COLORS[people.length % COLORS.length];

  people.push({
    name,
    color
  });

  // Maintain alphabetical order.

  people.sort((a, b) =>
    a.name.localeCompare(
      b.name,
      'en',
      { sensitivity: 'base' }
    )
  );

  inp.value = '';

  justAddedPerson = name;

  normalizeAssignments();
  renderPeople();
  renderItems();

  toast(`${name} has joined the squad`, 'ok2');

}


// The departing participant turns to dust before the list updates.
function removePerson(i) {
  const person = people[i];

  if (!person) return;

  const el = document.querySelector(
    `.squad-member[data-person-index="${i}"]`
  );

  const epoch = expenseEpoch;

  Shell.snap(el, () => {
    if (epoch !== expenseEpoch) return;

    const index = people.findIndex(
      p => p.name === person.name
    );

    if (index === -1) return;

    people.splice(index, 1);

    normalizeAssignments();
    renderPeople();
    renderItems();
  });
}


function normalizeAssignments() {
  const names = people.map(p => p.name);

  items.forEach(it => {
    if (it.kind === 'tax') {

    const previousNames = it.who || [];

    const participantsChanged =
        previousNames.length !== names.length ||
        names.some(
        name => !previousNames.includes(name)
        );

    it.who = [...names];
    it.lastWho = null;

    // Custom allocations must be reviewed
    // when the participant list changes.

    if (participantsChanged) {

        it.customTaxShares = null;

        if (it.taxMode === 'custom') {

        toast(
            'Participants changed. Review custom tax amounts.',
            'err'
        );

        }

    }

    return;
    }

    const hadPeople = (it.who || []).length > 0;

    it.who = (it.who || []).filter(
      n => names.includes(n)
    );

    it.lastWho = (it.lastWho || []).filter(
      n => names.includes(n)
    );

    // An item left empty on purpose stays unassigned until the
    // reader fixes it; one emptied by a removal goes to everyone.
    if (!it.who.length && hadPeople) {
      it.who = [...names];
    }
  });
}


function renderPeople() {

  const el = byId('peoplePills');

  byId('squadCount').textContent =
    people.length ? `· ${people.length}` : '';

  if (!people.length) {
    el.innerHTML = '<p class="empty-note">Add at least one participant to split the bill.</p>';
    return;
  }

  el.innerHTML = people.map((p, i) => `
    <div
      class="squad-member${p.name === justAddedPerson ? ' is-new' : ''}"
      style="${personVars(p)}"
      data-person-index="${i}"
    >
      ${Gem.html(p.color, { size: 'md', live: true, seed: p.name })}
      <span class="squad-name">${esc(p.name)}</span>
      <button
        type="button"
        class="squad-rm"
        aria-label="Remove ${esc(p.name)}"
        onclick="removePerson(${i})"
      ></button>
    </div>
  `).join('');

  if (justAddedPerson) {
    const added = el.querySelector('.squad-member.is-new');

    if (added) {
      Gem.pulse(added.querySelector('.gem'));

      el.scrollTo({
        left: added.offsetLeft - el.clientWidth / 2 + added.clientWidth / 2,
        behavior: Shell.reduceMotion() ? 'auto' : 'smooth'
      });
    }

    justAddedPerson = null;
  }

}


// ── Quantity-based item splitting ──────────────────────────────

function splitItem(itemId) {
    const it = getItem(itemId);

    if (!it || it.qty <= 1) return;

    // Convert the total item price into cents.
    const totalCents = toCents(it.price);

    // Divide the price without losing any cents.
    const shares = splitEqually(
        totalCents,
        it.qty
    );

    const idx = items.findIndex(
        x => x.id === itemId
    );

    const rows = [];

    for (let i = 0; i < it.qty; i++) {
        rows.push({
        id: nextId++,
        name: `${it.name} #${i + 1}`,
        kind: it.kind || 'product',
        price: fromCents(shares[i]),
        qty: 1,

        // Preserve the original item assignments.
        who: [...it.who],

        lastWho: null,
        splitChild: true
        });
    }

    items.splice(idx, 1, ...rows);

    rows.forEach(row => freshItemIds.add(row.id));

    renderItems();

    toast(
        `Split into ${it.qty} rows`,
        'ok2'
    );
    }


// ── Item assignment toggles ────────────────────────────────────

function toggleWho(itemId, personName) {
  const it = getItem(itemId);

  if (!it) return;

  if (it.kind === 'tax') {

    toast(
        'Use the Tax Allocation section to divide tax.',
        'err'
    );

    return;
  }

  const idx = it.who.indexOf(personName);

  // Everyone may be deselected: the item is then flagged as
  // unassigned and blocks balance and export until fixed.
  if (idx !== -1) {
    it.lastWho = [...it.who];
    it.who.splice(idx, 1);
  } else {
    it.lastWho = [...it.who];
    it.who.push(personName);
  }

  updateItemChips(itemId);
  renderSummary();
}

function toggleAll(itemId) {
  const it = getItem(itemId);

  if (!it) return;

  if (it.kind === 'tax') {

    toast(
        'Use the Tax Allocation section to divide tax.',
        'err'
    );

    return;
  }

  const allOn = it.who.length === people.length;

  if (allOn) {
    const restore =
      it.lastWho && it.lastWho.length
        ? it.lastWho.filter(
            n => people.some(p => p.name === n)
          )
        : null;

    it.who =
      restore && restore.length && restore.length < people.length
        ? restore
        : [];

  } else {
    if (it.who.length !== people.length) {
      it.lastWho = [...it.who];
    }

    it.who = people.map(p => p.name);
  }

  updateItemChips(itemId);
  renderSummary();
}


// Energy strip: one segment per participant sharing the item.
function stripGradient(it) {
  const colors = people
    .filter(p => (it.who || []).includes(p.name))
    .map(p => p.color);

  if (!colors.length) return 'var(--line-3)';
  if (colors.length === 1) return colors[0];

  const step = 100 / colors.length;

  return `linear-gradient(180deg, ${colors.map((c, i) =>
    `${c} ${(i * step).toFixed(1)}% ${((i + 1) * step).toFixed(1)}%`
  ).join(', ')})`;
}


// Update one item's chips in place, so only the stones that
// change state light up, without re-rendering the list.
function updateItemChips(itemId) {
  const it = getItem(itemId);

  const card = document.querySelector(
    `.item[data-id="${itemId}"]`
  );

  if (!it || !card) return;

  const allOn = it.who.length === people.length;

  const ac = card.querySelector('[data-all]');

  if (ac) {
    const wasAllOn = ac.classList.contains('on');

    ac.classList.toggle('on', allOn);
    ac.setAttribute('aria-pressed', String(allOn));

    if (allOn && !wasAllOn && !Shell.reduceMotion()) {
      Shell.restart(ac, 'sweep');
    }
  }

  card.querySelectorAll(
    '.a-chip[data-person]'
  ).forEach(chip => {
    const on = it.who.includes(chip.dataset.person);
    const was = chip.classList.contains('on');
    const gem = chip.querySelector('.gem');

    chip.classList.toggle('on', on);
    chip.setAttribute('aria-pressed', String(on));

    Gem.setOn(gem, on);

    if (on && !was) Gem.pulse(gem);
  });

  card.style.setProperty('--strip', stripGradient(it));
  syncUnassigned(card, it);
}


// An item nobody shares gets a visible warning on its card.
const UNASSIGNED_NOTE = 'Not assigned. Select at least one person.';

function syncUnassigned(card, it) {
  const empty = it.kind !== 'tax' && !it.who.length;
  let note = card.querySelector('.item-warn');

  card.classList.toggle('is-unassigned', empty);

  if (empty && !note) {
    note = document.createElement('p');
    note.className = 'item-warn';
    note.setAttribute('role', 'alert');
    note.textContent = UNASSIGNED_NOTE;
    card.appendChild(note);
  } else if (!empty && note) {
    note.remove();
  }
}


// ── Render receipt items ───────────────────────────────────────

function renderItems() {
  const el = byId('itemsList');

  if (!items.length) {
    el.innerHTML = `
      <p class="empty-note">
        No items yet. Scan a receipt, or add items below.
      </p>
    `;

    freshItemIds.clear();
    assembleNextRender = false;

    renderSummary();
    return;
  }

  const assemble = assembleNextRender && !Shell.reduceMotion();

  // Purchased products are numbered; tax and tip are not.
  let productNo = 0;

  el.innerHTML = items.map((it, index) => {
    const isProduct = it.kind !== 'tax' && it.kind !== 'tip';
    const number = isProduct ? ++productNo : 0;
    const unassigned = it.kind !== 'tax' && !it.who.length;
    const allOn =
      it.who.length === people.length;

    const chips = people.map(p => {
      const on = it.who.includes(p.name);

      return `
        <button
          type="button"
          class="a-chip${on ? ' on' : ''}"
          data-person="${esc(p.name)}"
          data-item="${it.id}"
          aria-pressed="${on}"
          style="${personVars(p)}"
        >
          ${Gem.html(p.color, { size: 'sm', on, seed: p.name })}
          ${esc(p.name)}
        </button>
      `;
    }).join('');

    const kindTag =
      it.kind === 'tax'
        ? '<span class="kind-tag">Tax</span>'
        : it.kind === 'tip'
          ? '<span class="kind-tag kind-tag--tip">Tip</span>'
          : '';

    const qtyRow =
      it.qty > 1 && !it.splitChild
        ? `
          <span class="qty-badge">×${it.qty}</span>
          <button type="button" class="split-btn" data-split="${it.id}">
            Split into ${it.qty}
          </button>
        `
        : it.splitChild
          ? '<span class="split-label">↳ split row</span>'
          : '';

    const meta = kindTag || qtyRow
      ? `<div class="item-meta">${kindTag}${qtyRow}</div>`
      : '';

    const taxModeLabel =
      it.taxMode === 'proportional'
        ? 'Proportional'
        : it.taxMode === 'custom'
          ? 'Custom'
          : 'Equal split';

    const assignment = it.kind === 'tax'
      ? `
        <div class="tax-note">
          <span>Tax allocation: <strong>${taxModeLabel}</strong></span>
          <button type="button" class="link-btn" data-tax-jump>Adjust</button>
        </div>
      `
      : `
        <div class="assign">
          <button
            type="button"
            class="all-chip${allOn ? ' on' : ''}"
            data-all="${it.id}"
            aria-pressed="${allOn}"
            aria-label="Assign to everyone"
          >
            ${ICONS.infinity} ALL
          </button>
          ${chips}
        </div>
      `;

    const classes = ['item'];

    if (it.splitChild) classes.push('is-split');
    if (unassigned) classes.push('is-unassigned');
    if (assemble) classes.push('assemble');
    else if (freshItemIds.has(it.id) && !Shell.reduceMotion()) classes.push('is-fresh');

    return `
      <div
        class="${classes.join(' ')}"
        data-id="${it.id}"
        style="--strip:${stripGradient(it)};--n:${Math.min(index, 20)}"
      >
        <div class="item-top${number ? ' item-top--num' : ''}">
          ${number ? `<span class="item-no" aria-hidden="true">${number}</span>` : ''}
          <input
            class="iname"
            data-id="${it.id}"
            value="${esc(it.name)}"
            aria-label="Item name"
            autocomplete="off"
          />

          <div class="price-wrap">
            <span class="sym">$</span>
            <input
              class="inp-price"
              type="number"
              step="0.01"
              inputmode="decimal"
              data-id="${it.id}"
              value="${it.price.toFixed(2)}"
              aria-label="Price of ${esc(it.name)}"
            />
          </div>

          <button
            type="button"
            class="item-del"
            data-del="${it.id}"
            aria-label="Delete ${esc(it.name)}"
          >
            ${ICONS.trash}
          </button>
        </div>

        ${meta}
        ${assignment}
        ${unassigned ? `<p class="item-warn" role="alert">${UNASSIGNED_NOTE}</p>` : ''}
      </div>
    `;
  }).join('');

  freshItemIds.clear();
  assembleNextRender = false;

  // Update item names.

  el.querySelectorAll('.iname').forEach(inp => {
    inp.addEventListener('change', function () {
      const it = getItem(
        Number(this.dataset.id)
      );

      if (it) {
        it.name = this.value;
      }
    });
  });

  // Update item prices.

  el.querySelectorAll('.inp-price').forEach(inp => {
    inp.addEventListener('change', function () {
      const it = getItem(
        Number(this.dataset.id)
      );

      if (it) {
        it.price = parseFloat(this.value) || 0;

        renderSummary();
      }
    });
  });

  renderSummary();
}


// ── Delegated item event handling ──────────────────────────────

byId('itemsList').addEventListener(
  'click',
  function (e) {

    const delBtn = e.target.closest('[data-del]');

    if (delBtn) {
      deleteItem(Number(delBtn.dataset.del));
      return;
    }

    const splitBtn = e.target.closest('[data-split]');

    if (splitBtn) {
      splitItem(Number(splitBtn.dataset.split));
      return;
    }

    const allChip = e.target.closest('[data-all]');

    if (allChip) {
      toggleAll(Number(allChip.dataset.all));
      return;
    }

    const taxJump = e.target.closest('[data-tax-jump]');

    if (taxJump) {
      const target = byId('taxAllocation');

      if (target) {
        target.scrollIntoView({
          behavior: Shell.reduceMotion() ? 'auto' : 'smooth',
          block: 'start'
        });
      }

      return;
    }

    const pChip = e.target.closest(
      '.a-chip[data-person]'
    );

    if (pChip) {
      toggleWho(
        Number(pChip.dataset.item),
        pChip.dataset.person
      );

      return;
    }
  }
);


// ── Delete item ────────────────────────────────────────────────

function deleteItem(id) {
  const card = document.querySelector(
    `.item[data-id="${id}"]`
  );

  const remove = () => {
    items = items.filter(
      x => x.id !== id
    );

    renderItems();
  };

  if (!card || Shell.reduceMotion()) {
    remove();
    return;
  }

  if (card.classList.contains('is-leaving')) return;

  card.classList.add('is-leaving');

  setTimeout(remove, 220);
}


// ── Manual item entry ──────────────────────────────────────────

function addManualItem() {
  const nameEl = byId('newItemName');
  const priceEl = byId('newItemPrice');

  const name = nameEl.value.trim();

  if (!name) {
    nameEl.focus();
    return;
  }

  const id = nextId++;

  items.push({
    id,
    name,
    kind: name.toLowerCase() === 'tax'
      ? 'tax'
      : name.toLowerCase() === 'tip'
        ? 'tip'
        : 'product',
    taxMode: 'equal',
    customTaxShares: null,
    price: parseFloat(priceEl.value) || 0,
    qty: 1,
    who: people.map(p => p.name),
    lastWho: null,
    splitChild: false
  });

  freshItemIds.add(id);

  nameEl.value = '';
  priceEl.value = '';

  renderItems();
}



// ============================================================
// SPLITFINITY — THE BALANCE PROTOCOL
// The verification logic is unchanged from the original card.
// The engine markup is permanent, so its animations only run
// when the status actually changes.
// ============================================================

function getBalanceState(result) {

  if (!items.length && !storeInfo.total) {
    return {
      status: 'idle',
      title: 'Awaiting Resources',
      message: 'Scan a receipt or add items to begin.',
      issues: [],
      delta: null,
      ledger: []
    };
  }

  const {
    grandTotalCents,
    allocatedCents,
    differenceCents,
    unassignedItems,
    isBalanced
  } = result;

  // The backend currently returns zero for unknown totals.
  const hasReceiptTotal =
    Number.isFinite(storeInfo.total) &&
    storeInfo.total > 0;

  const receiptTotalCents = hasReceiptTotal
    ? toCents(storeInfo.total)
    : null;

  const receiptValidation = hasReceiptTotal
    ? validateReceipt(
        receiptTotalCents,
        grandTotalCents
      )
    : null;

  const receiptBalanced =
    receiptValidation?.isBalanced === true;

  const allocationBalanced =
    isBalanced &&
    unassignedItems.length === 0;

  const receiptDifference = receiptValidation
    ? receiptValidation.differenceCents
    : null;

  const receiptMessage =
    receiptDifference === null || receiptDifference === 0
      ? ''
      : receiptDifference > 0
        ? `${formatMoney(receiptDifference)} is missing from the calculated bill.`
        : `${formatMoney(Math.abs(receiptDifference))} exceeds the original receipt total.`;

  // Every problem found, so nothing useful is hidden.
  const errors = result.allocationErrors || [];
  const errorItemIds = new Set(errors.map(error => error.itemId));

  const issues = [
    ...errors.map(error => error.message),
    ...unassignedItems
      .filter(item => !errorItemIds.has(item.id))
      .map(item => `${item.name || 'An item'} is not assigned to anyone.`),
    ...(receiptMessage ? [receiptMessage] : [])
  ];

  let status;
  let title;
  let message;
  let delta = null;

  // Determine the overall balance status.

  if (!allocationBalanced) {

    status = 'disturbed';
    title = 'Balance Disturbed';

    const allocationError = errors[0];

    if (allocationError) {

      message = allocationError.message;

      if (
        Number.isSafeInteger(allocationError.differenceCents) &&
        allocationError.differenceCents !== 0
      ) {
        delta = {
          cents: Math.abs(allocationError.differenceCents),
          label: allocationError.differenceCents > 0
            ? 'of tax is not allocated'
            : 'of tax is allocated twice'
        };
      }

    } else {

      message =
        'Some items are not fully assigned. Review the allocations.';

    }

    if (!delta && result.unassignedCents) {
      delta = {
        cents: Math.abs(result.unassignedCents),
        label: 'is not assigned to anyone'
      };
    }

  } else if (
    hasReceiptTotal &&
    !receiptBalanced
  ) {

    status = 'disturbed';
    title = 'Balance Disturbed';
    message = receiptMessage;

    delta = {
      cents: Math.abs(receiptDifference),
      label: receiptDifference > 0
        ? 'missing compared with the receipt total'
        : 'more than the receipt total'
    };

  } else if (hasReceiptTotal) {

    status = 'balanced';
    title = 'Perfectly Balanced';
    message = 'As all bills should be.';

  } else {

    // Allocations balance, but there is no receipt to verify.
    status = 'manual';
    title = 'Allocations Balanced';
    message =
      'Every expense is allocated. No original receipt total is available to verify against.';

  }

  const ledger = [
    ['Original receipt total', hasReceiptTotal ? formatMoney(receiptTotalCents) : 'Not available', ''],
    ['Calculated bill total', formatMoney(grandTotalCents), ''],
    ['Participant allocations', formatMoney(allocatedCents), ''],
    [
      'Receipt difference',
      receiptDifference === null ? 'N/A' : formatMoney(receiptDifference),
      receiptDifference === null ? '' : receiptDifference === 0 ? 'is-good' : 'is-bad',
      'divider'
    ],
    ['Allocation difference', formatMoney(differenceCents), differenceCents === 0 ? 'is-good' : 'is-bad'],
    ['Unassigned items', String(unassignedItems.length), unassignedItems.length === 0 ? 'is-good' : 'is-bad']
  ];

  return { status, title, message, issues, delta, ledger };
}


const BALANCE_BADGES = {
  idle: 'Standby',
  balanced: 'Verified',
  manual: 'Unverified',
  disturbed: 'Review'
};

const BALANCE_LABELS = {
  idle: 'Standby',
  balanced: 'Balanced',
  manual: 'Manual',
  disturbed: 'Disturbed'
};


function applyBalanceState(state) {

  const bp = byId('balanceProtocol');

  if (!bp) return;

  const previous = lastBalanceStatus;
  const next = state.status;

  ['idle', 'balanced', 'manual', 'disturbed'].forEach(status => {
    bp.classList.toggle(`bp--${status}`, status === next);
  });

  byId('bpBadge').textContent = BALANCE_BADGES[next];
  byId('bpTitle').textContent = state.title;
  byId('bpSub').textContent = state.message;

  // The discrepancy, stated plainly.
  const deltaEl = byId('bpDelta');

  if (next === 'disturbed' && state.delta) {
    deltaEl.innerHTML = `
      <strong>${formatMoney(state.delta.cents)}</strong>
      <span>${esc(state.delta.label)}</span>
    `;
    deltaEl.hidden = false;
  } else {
    deltaEl.hidden = true;
  }

  const issuesEl = byId('bpIssues');
  const extraIssues = state.issues.filter(issue => issue !== state.message);

  if (next === 'disturbed' && extraIssues.length) {
    issuesEl.innerHTML = extraIssues.map(issue => `<li>${esc(issue)}</li>`).join('');
    issuesEl.hidden = false;
  } else {
    issuesEl.hidden = true;
  }

  const ledgerEl = byId('bpLedger');

  if (state.ledger.length) {
    ledgerEl.innerHTML = state.ledger.map(([label, value, cls, row]) => `
      <div class="${row || ''}">
        <dt>${label}</dt>
        <dd class="${cls || ''}">${esc(value)}</dd>
      </div>
    `).join('');
    ledgerEl.hidden = false;
  } else {
    ledgerEl.hidden = true;
  }

  // Stones: lit when allocations hold, unstable when disturbed.
  const lit = next === 'balanced' || next === 'manual';

  bp.querySelectorAll('.bp-slot .gem').forEach(gem => {
    Gem.setOn(gem, lit);
    gem.classList.toggle('is-unstable', next === 'disturbed');
  });

  // The verified state is shared with decoration (the finale
  // relic) so nothing can look "complete" unless it is.
  document.documentElement.dataset.balance = next;

  if (next !== previous) {

    if (next === 'balanced') {

      if (Shell.isVisible('balance')) {
        igniteBalance();
      } else {
        pendingIgnition = true;
      }

    } else {

      pendingIgnition = false;

      if (
        next === 'disturbed' &&
        (previous === 'balanced' || previous === 'manual') &&
        !Shell.reduceMotion()
      ) {
        Shell.restart(bp, 'bp--shake');
      }

    }

  }

  lastBalanceStatus = next;
}


// The six-stone activation sequence.
function igniteBalance() {

  const bp = byId('balanceProtocol');

  if (!bp || Shell.reduceMotion()) return;

  Shell.restart(bp, 'bp--igniting');

  clearTimeout(igniteBalance.timer);

  igniteBalance.timer = setTimeout(() => {
    bp.classList.remove('bp--igniting');
  }, 2600);

  const flash = document.createElement('div');
  flash.className = 'balance-flash';
  document.body.appendChild(flash);

  setTimeout(() => flash.remove(), 1600);
}



// ============================================================
// SPLITFINITY — EXPANDABLE EXPENSE BREAKDOWN
// ============================================================

// Preserve expanded sections when the summary re-renders.
const expandedSummarySections = new Set();


// ── Render all receipt items ──────────────────────────────────

function renderReceiptBreakdown(result) {

  if (!items.length) {
    return '';
  }

  const isOpen = expandedSummarySections.has('receipt');

  const productCount = items.filter(it =>
    (it.kind || 'product') === 'product'
  ).length;

  return `
    <details
      class="expense-accordion receipt-accordion"
      data-section="receipt"
      ${isOpen ? 'open' : ''}
    >

      <summary>
        <span class="acc-icon">${ICONS.receipt}</span>

        <div>
          <div class="acc-title">All receipt items</div>
          <div class="acc-meta">${productCount} items</div>
        </div>

        <strong class="acc-amount">
          ${formatMoney(result.grandTotalCents)}
        </strong>

        ${ICONS.chevron}
      </summary>

      <div class="acc-body">

        ${items.map(item => {

          const assignedPeople = people.filter(
            person => (item.who || []).includes(person.name)
          );

          return `
            <div class="acc-row">
              <span class="acc-row-name">
                ${esc(item.name)}
                <small>
                  ${assignedPeople.length
                    ? esc(
                        assignedPeople
                          .map(person => person.name)
                          .join(', ')
                      )
                    : 'Unassigned'}
                </small>
              </span>

              <span class="acc-row-amount">
                ${formatMoney(toCents(item.price))}
              </span>
            </div>
          `;

        }).join('')}

        <div class="acc-foot">
          <span>Receipt items total</span>
          <strong>${formatMoney(result.grandTotalCents)}</strong>
        </div>

      </div>

    </details>
  `;
}


function getItemKind(itemId) {

  const item = getItem(itemId);

  return item?.kind || 'product';
}


function getParticipantExpenseDetails(result, personName) {

  const entries =
    result.breakdown[personName] || [];

  const products = entries.filter(
    entry => getItemKind(entry.itemId) === 'product'
  );

  const adjustments = entries.filter(
    entry => getItemKind(entry.itemId) !== 'product'
  );

  const subtotalCents = products.reduce(
    (sum, entry) => sum + entry.shareCents,
    0
  );

  const taxCents = adjustments
    .filter(
      entry => getItemKind(entry.itemId) === 'tax'
    )
    .reduce(
      (sum, entry) => sum + entry.shareCents,
      0
    );

  const tipCents = adjustments
    .filter(
      entry => getItemKind(entry.itemId) === 'tip'
    )
    .reduce(
      (sum, entry) => sum + entry.shareCents,
      0
    );

  return {
    products,
    adjustments,
    subtotalCents,
    taxCents,
    tipCents,
    itemCount: products.length
  };
}


// ── Render individual participant breakdowns ─────────────────

function renderParticipantBreakdowns(result) {

  const grand = Math.max(1, Math.abs(result.grandTotalCents));

  return people.map(person => {

    const details =
      getParticipantExpenseDetails(
        result,
        person.name
      );

    const totalCents =
      result.totals[person.name] || 0;

    const sectionKey =
      `person:${person.name}`;

    const isOpen =
      expandedSummarySections.has(sectionKey);

    const itemLabel =
      details.itemCount === 1
        ? 'item'
        : 'items';

    const share = Math.max(0, Math.min(100, (totalCents / grand) * 100));

    return `
      <details
        class="expense-accordion participant-accordion"
        data-section="${esc(sectionKey)}"
        style="${personVars(person)}"
        ${isOpen ? 'open' : ''}
      >

        <summary>
          <span class="acc-icon">
            ${Gem.html(person.color, { size: 'sm', seed: person.name })}
          </span>

          <div>
            <div class="acc-title">${esc(person.name)}</div>
            <div class="acc-meta">${details.itemCount} ${itemLabel}</div>
            <span class="share-bar"><i style="width:${share.toFixed(1)}%"></i></span>
          </div>

          <strong class="acc-amount">
            ${formatMoney(totalCents)}
          </strong>

          ${ICONS.chevron}
        </summary>

        <div class="acc-body">

          ${details.products.length
            ? details.products.map(item => `
                <div class="acc-row">
                  <span class="acc-row-name">${esc(item.itemName)}</span>
                  <span class="acc-row-amount">${formatMoney(item.shareCents)}</span>
                </div>
              `).join('')
            : '<div class="acc-empty">No purchased items.</div>'
          }

          <div class="acc-foot">
            <span>Items subtotal</span>
            <strong>${formatMoney(details.subtotalCents)}</strong>
          </div>

          ${details.adjustments.map(item => `
            <div class="acc-adjust">
              <span>
                ${esc(
                  getItemKind(item.itemId) === 'tax'
                    ? 'Tax share'
                    : getItemKind(item.itemId) === 'tip'
                      ? 'Tip share'
                      : item.itemName
                )}
              </span>
              <span>${formatMoney(item.shareCents)}</span>
            </div>
          `).join('')}

          <div class="acc-foot acc-foot--final">
            <span>Total amount</span>
            <strong>${formatMoney(totalCents)}</strong>
          </div>

        </div>

      </details>
    `;

  }).join('');
}


// ── Preserve accordion state ─────────────────────────────────

function initializeExpenseAccordions() {

  const wrap = byId('summaryWrap');

  wrap.querySelectorAll(
    '.expense-accordion'
  ).forEach(section => {

    section.addEventListener('toggle', () => {

      // Ignore events from previously rendered sections.
      if (!section.isConnected) return;

      const key = section.dataset.section;

      if (section.open) {
        expandedSummarySections.add(key);
      } else {
        expandedSummarySections.delete(key);
      }

      updateAccordionToggleButton();

    });

  });

  updateAccordionToggleButton();
}


// ── Expand / collapse all participant sections ────────────────

function toggleAllExpenseSections() {

  const sections = Array.from(
    document.querySelectorAll(
      '#summaryWrap .participant-accordion'
    )
  );

  const allOpen = sections.every(
    section => section.open
  );

  sections.forEach(section => {

    section.open = !allOpen;

    const key = section.dataset.section;

    if (section.open) {
      expandedSummarySections.add(key);
    } else {
      expandedSummarySections.delete(key);
    }

  });

  updateAccordionToggleButton();
}


function updateAccordionToggleButton() {

  const button = byId('toggleExpenseSections');

  if (!button) return;

  const sections = Array.from(
    document.querySelectorAll(
      '#summaryWrap .participant-accordion'
    )
  );

  button.textContent =
    sections.length &&
    sections.every(section => section.open)
      ? 'Collapse all'
      : 'Expand all';
}



// ============================================================
// SPLITFINITY — ADVANCED TAX ALLOCATION
// ============================================================


// ── Tax allocation method ────────────────────────────────────

function setTaxMode(itemId, mode) {

  const item = getItem(itemId);

  if (!item || item.kind !== 'tax') return;

  if (
    !['equal', 'proportional', 'custom'].includes(mode)
  ) {
    return;
  }

  // Initialize custom allocation using equal shares.

  if (mode === 'custom' && !item.customTaxShares) {

    const taxCents = toCents(item.price);

    item.customTaxShares = Object.create(null);

    if (people.length && taxCents >= 0) {

      const shares = splitEqually(
        taxCents,
        people.length
      );

      people.forEach((person, index) => {

        item.customTaxShares[person.name] =
          shares[index];

      });

    }

  }

  item.taxMode = mode;

  renderItems();
}


// ── Validate and store custom tax amounts ─────────────────────

function updateCustomTaxShare(
  itemId,
  personIndex,
  value
) {

  const item = getItem(itemId);
  const person = people[personIndex];

  if (!item || item.kind !== 'tax' || !person) {
    return;
  }

  if (!item.customTaxShares) {
    item.customTaxShares = Object.create(null);
  }

  const input = String(value).trim();

  let cents = null;

  // Accept only non-negative monetary amounts
  // with a maximum of two decimal places.

  if (/^\d+(\.\d{1,2})?$/.test(input)) {

    try {

      cents = toCents(input);

    } catch {

      cents = null;

    }

  }

  item.customTaxShares[person.name] = cents;

  // Update financial results without replacing
  // the input currently being edited.

  renderSummary(true);
}


// ── Reset custom allocation to equal shares ───────────────────

function resetCustomTaxShares(itemId) {

  const item = getItem(itemId);

  if (!item || item.kind !== 'tax') return;
  if (!people.length) return;

  const taxCents = toCents(item.price);

  if (taxCents < 0) {

    toast('Tax cannot be negative', 'err');

    return;
  }

  const shares = splitEqually(
    taxCents,
    people.length
  );

  item.customTaxShares = Object.create(null);

  people.forEach((person, index) => {

    item.customTaxShares[person.name] =
      shares[index];

  });

  item.taxMode = 'custom';

  renderSummary();
}


// ── Read a participant's calculated tax share ─────────────────

function getCalculatedTaxShare(
  result,
  personName,
  itemId
) {

  const entries =
    result.breakdown[personName] || [];

  const entry = entries.find(
    entry => entry.itemId === itemId
  );

  return entry ? entry.shareCents : 0;
}


// ── Calculate tax allocation status ───────────────────────────

function getTaxAllocationStatus(item, result) {

  const taxCents = toCents(item.price);

  if (taxCents < 0) {

    return {
      valid: false,
      allocatedCents: 0,
      differenceCents: taxCents,
      message: 'Tax cannot be negative.'
    };

  }

  if (!people.length) {

    return {
      valid: false,
      allocatedCents: 0,
      differenceCents: taxCents,
      message: 'Add participants first.'
    };

  }

  const mode = item.taxMode || 'equal';

  let allocatedCents = 0;
  let valid = true;
  let message = '';

  if (mode === 'custom') {

    const shares = people.map(person => {

      return item.customTaxShares?.[person.name];

    });

    const validInputs = shares.every(
      share =>
        Number.isSafeInteger(share) &&
        share >= 0
    );

    allocatedCents = shares.reduce(
      (sum, share) => {

        return sum + (
          Number.isSafeInteger(share) && share >= 0
            ? share
            : 0
        );

      },
      0
    );

    if (!validInputs) {

      valid = false;

      message =
        'Enter a valid tax amount for every participant.';

    } else {

      const validation =
        validateCustomAllocation(taxCents, shares);

      valid = validation.isBalanced;

      if (!valid) {

        message = validation.differenceCents > 0

          ? `${formatMoney(validation.differenceCents)} of tax remains unallocated.`

          : `${formatMoney(Math.abs(validation.differenceCents))} of excess tax has been allocated.`;

      }

    }

  } else {

    allocatedCents = people.reduce(
      (sum, person) => {

        return sum + getCalculatedTaxShare(
          result,
          person.name,
          item.id
        );

      },
      0
    );

    valid = allocatedCents === taxCents;

  }

  const differenceCents =
    taxCents - allocatedCents;

  return {
    valid,
    allocatedCents,
    differenceCents,

    message: valid
      ? 'Tax allocation complete.'
      : message || 'Review your tax allocation.'
  };
}


// ── Render tax allocation status ─────────────────────────────

function renderTaxAllocationStatus(item, result) {

  const status =
    getTaxAllocationStatus(item, result);

  return `
    <div class="tax-status-row">
      <span>Allocated tax</span>
      <strong>${formatMoney(status.allocatedCents)}</strong>
    </div>

    <div class="tax-status-row">
      <span>Tax difference</span>
      <strong class="${status.valid ? 'tax-valid' : 'tax-invalid'}">
        ${formatMoney(status.differenceCents)}
      </strong>
    </div>

    <div class="tax-status-message ${status.valid ? 'tax-valid' : 'tax-invalid'}">
      ${status.valid ? '✓' : '⚠'}
      ${esc(status.message)}
    </div>
  `;
}


// ── Refresh status without replacing custom inputs ────────────

function refreshTaxAllocationStatus(result) {

  const taxItems = items.filter(
    item => item.kind === 'tax'
  );

  taxItems.forEach(item => {

    const statusEl = byId(`taxStatus-${item.id}`);

    if (statusEl) {

      statusEl.innerHTML =
        renderTaxAllocationStatus(item, result);

    }

  });
}


// ── Render complete tax allocation interface ──────────────────

const TAX_MODES = [
  ['equal', 'Equal'],
  ['proportional', 'Proportional'],
  ['custom', 'Custom']
];

function renderTaxAllocation(result) {

  const wrap = byId('taxAllocationWrap');

  if (!wrap) return;

  const taxItems = items.filter(
    item => item.kind === 'tax'
  );

  if (!taxItems.length) {

    wrap.innerHTML = '';

    return;
  }

  wrap.innerHTML = `
    <section class="plate plate--tax" id="taxAllocation">

      <header class="plate-head">
        <h2 class="plate-title">Tax Allocation</h2>
        <p class="plate-note">How should tax be divided?</p>
      </header>

      ${taxItems.map(item => {

        const mode = item.taxMode || 'equal';

        const taxCents = toCents(item.price);

        const subtotalCents = Object.values(
          result.productSubtotals
        ).reduce(
          (sum, amount) => sum + amount,
          0
        );

        return `
          <section class="tax-block">

            <div class="tax-overview">
              <div class="tax-overview-box">
                <span>Assigned items subtotal</span>
                <strong>${formatMoney(subtotalCents)}</strong>
              </div>

              <div class="tax-overview-box">
                <span>${esc(item.name)}</span>
                <strong class="tax-highlight">${formatMoney(taxCents)}</strong>
              </div>
            </div>

            <span class="field-label" id="taxModeLabel-${item.id}">Split method</span>

            <div class="seg" role="radiogroup" aria-labelledby="taxModeLabel-${item.id}">
              ${TAX_MODES.map(([value, label]) => `
                <button
                  type="button"
                  role="radio"
                  aria-checked="${mode === value}"
                  class="${mode === value ? 'on' : ''}"
                  onclick="setTaxMode(${item.id}, '${value}')"
                >${label}</button>
              `).join('')}
            </div>

            <p class="method-note">
              ${
                mode === 'equal'
                  ? 'Tax is divided equally among all participants.'
                  : mode === 'proportional'
                    ? 'Tax is divided according to each participant’s purchased item subtotal. If all spending is zero, tax is split equally.'
                    : 'Enter the exact tax amount for each participant.'
              }
            </p>

            ${people.map((person, index) => {

              const subtotal =
                result.productSubtotals[person.name] || 0;

              const calculatedShare =
                getCalculatedTaxShare(
                  result,
                  person.name,
                  item.id
                );

              const customShare =
                item.customTaxShares?.[person.name];

              const customValue =
                Number.isSafeInteger(customShare)
                  ? fromCents(customShare).toFixed(2)
                  : '';

              return `
                <div class="tax-person">

                  <div class="tax-person-info">
                    ${Gem.html(person.color, { size: 'sm', seed: person.name })}
                    <div>
                      <div class="tax-person-name">${esc(person.name)}</div>
                      <div class="tax-person-sub">Subtotal ${formatMoney(subtotal)}</div>
                    </div>
                  </div>

                  ${mode === 'custom' ? `
                    <div class="tax-input-wrap">
                      <span>$</span>
                      <input
                        type="text"
                        inputmode="decimal"
                        class="tax-custom-input"
                        value="${customValue}"
                        placeholder="0.00"
                        aria-label="Tax share for ${esc(person.name)}"
                        oninput="updateCustomTaxShare(${item.id}, ${index}, this.value)"
                      />
                    </div>
                  ` : `
                    <strong class="tax-share" style="color:${person.color}">
                      ${formatMoney(calculatedShare)}
                    </strong>
                  `}

                </div>
              `;

            }).join('')}

            ${mode === 'custom' ? `
              <button
                type="button"
                class="btn btn-ghost tax-reset-btn"
                onclick="resetCustomTaxShares(${item.id})"
              >
                Reset to equal amounts
              </button>
            ` : ''}

            <div
              class="tax-status"
              id="taxStatus-${item.id}"
              aria-live="polite"
            >
              ${renderTaxAllocationStatus(item, result)}
            </div>

          </section>
        `;

      }).join('')}

    </section>
  `;
}


// ── Expense summary ───────────────────────────────────────────

function renderSummary(preserveTaxInputs = false) {

  const wrap = byId('summaryWrap');
  const bifrost = byId('bifrostWrap');

  // Calculate all amounts using the calculation engine.
  const result = calculateBill(items, people);

  applyBalanceState(getBalanceState(result));

  bifrost.innerHTML = renderExportControls(result);

  TheSnap.sync();

  if (
    !people.length &&
    !items.length &&
    !storeInfo.total
  ) {

    wrap.innerHTML = '';

    byId('taxAllocationWrap').innerHTML = '';

    return;

  }

  if (preserveTaxInputs) {

    refreshTaxAllocationStatus(result);

  } else {

    renderTaxAllocation(result);

  }

  const grandTotal = result.grandTotalCents;

  // Remove stale participant accordion states.
  const validSections = new Set([
    'receipt',
    ...people.map(person => `person:${person.name}`)
  ]);

  for (const key of expandedSummarySections) {

    if (!validSections.has(key)) {
      expandedSummarySections.delete(key);
    }

  }

  const productCount = items.filter(it =>
    (it.kind || 'product') === 'product'
  ).length;

  wrap.innerHTML = `
    <section class="plate plate--reckoning">

      <header class="plate-head">
        <span class="kicker">The Final Reckoning</span>
        <h2 class="plate-title">Expense Summary</h2>
      </header>

      <div class="reckon-hero">
        <div>
          <div class="reckon-store">${esc(storeInfo.store || 'Current Bill')}</div>
          <div class="reckon-meta">
            ${purchaseDate ? `${formatPurchaseDate(purchaseDate)} · ` : ''}${productCount} items · ${people.length} participants
          </div>
        </div>

        <div class="reckon-total">
          <span>TOTAL BILL</span>
          <strong>${formatMoney(grandTotal)}</strong>
        </div>
      </div>

      ${people.length ? `
        <div class="section-row">
          <span>Individual totals</span>
          <button
            type="button"
            class="link-btn"
            id="toggleExpenseSections"
            onclick="toggleAllExpenseSections()"
          >
            Expand all
          </button>
        </div>

        ${renderParticipantBreakdowns(result)}
      ` : ''}

      ${items.length ? `
        <div class="section-row"><span>Receipt</span></div>
        ${renderReceiptBreakdown(result)}
      ` : ''}

      <div class="reckon-allocated">
        <span>Total allocated</span>
        <strong>${formatMoney(result.allocatedCents)}</strong>
      </div>

    </section>
  `;

  initializeExpenseAccordions();
}


// ── Application initialization ─────────────────────────────────

// ── The Snap: clearing the current expense ─────────────────────
// js/the-snap.js asks twice and plays the disintegration; the
// state itself is reset here, where it lives. Nothing outside the
// expense is touched: sign-in, the offline copy, the service
// worker and settings all stay as they are.

function todayIso() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// True when clearing would change anything, including a partly
// entered expense (a store name, a changed squad, a photo).
function hasExpenseData() {
  const squadChanged =
    people.length !== DEFAULT_PEOPLE.length ||
    people.some((p, i) => p.name !== DEFAULT_PEOPLE[i].name || p.color !== DEFAULT_PEOPLE[i].color);

  return Boolean(
    uploads.length ||
    items.length ||
    storeInfo.store.trim() ||
    storeInfo.total || storeInfo.tax || storeInfo.tip || storeInfo.discount ||
    squadChanged ||
    (purchaseDate && purchaseDate !== todayIso()) ||
    byId('purchaseDateError').textContent
  );
}

// Back to exactly the state of a fresh launch. Safe to call more
// than once; works offline (nothing is fetched).
function resetExpense() {
  expenseEpoch++;

  clearInterval(scanTicker);
  scanTicker = 0;

  // Receipt photos, their prepared copies and the file pickers.
  uploads = [];
  uploadMode = 'none';
  ['fileInput', 'cameraInput'].forEach(id => { byId(id).value = ''; });

  // Receipt, products, assignments and tax allocations (the tax
  // mode and custom shares live on the tax items themselves).
  items = [];
  nextId = 0;
  storeInfo = { store: '', tax: 0, discount: 0, tip: 0, total: 0 };
  manualStoreName = false;

  // The starting squad, with its own colours.
  people = DEFAULT_PEOPLE.map(p => ({ ...p }));

  // Interface state belonging to the old expense.
  justAddedPerson = null;
  freshItemIds = new Set();
  assembleNextRender = false;
  pendingIgnition = false;
  expandedSummarySections.clear();
  clearTimeout(igniteBalance.timer);
  byId('balanceProtocol').classList.remove('bp--igniting', 'bp--shake');

  resetExportPreferences();

  // Typed but not yet added values, and scan messages.
  ['storeNameInput', 'personInput', 'newItemName', 'newItemPrice'].forEach(id => {
    const el = byId(id);
    if (el) el.value = '';
  });

  const st = byId('scanSt');
  st.textContent = '';
  st.className = 'scan-st';
  byId('dropZone').classList.remove('scan-done', 'scan-fail', 'is-scanning');

  // Today's date, then the same renders as a fresh launch.
  initializePurchaseDetails();
  renderUploads();
  renderStoreStrip();
  renderPeople();
  renderItems();
  renderSummary();
}


// ── Cloudflare deployment (offline app and sign-out) ───────────
// Only the Worker build (scripts/build.mjs) carries this marker;
// with the local Python server none of this runs.

const IS_WORKER_BUILD = Boolean(
  document.querySelector('meta[name="splitfinity-deploy"][content="worker"]')
);

function sessionEndedNotice() {
  setTimeout(() => {
    const st = byId('scanSt');
    if (!st) return;
    st.innerHTML = '✕ Your session has ended. <a href="/login">Sign in again</a> to scan receipts.';
  }, 0);
}

// The installed app opens from its offline copy, so page loads
// rarely reach the server. Once the page is up and online, this
// confirms the session (the server also renews the cookie). If it
// has ended, or the password was changed, the offline copy is
// deleted so the next launch asks for the password; the current
// bill stays on screen. Offline or on errors nothing changes.
async function checkSession() {
  if (navigator.onLine === false) return;

  let state;
  try {
    const res = await fetch('/auth/session', { cache: 'no-store', credentials: 'same-origin' });
    if (!res.ok) return;
    state = await res.json();
  } catch (e) {
    return;
  }
  if (!state || state.authenticated !== false) return;

  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('splitfinity-') && k !== 'splitfinity-fonts').map(k => caches.delete(k)));
  } catch (e) { /* nothing cached */ }

  toast('Your session has ended. Sign in again to keep using Splitfinity.', 'err');
}

async function signOut() {
  const btn = byId('signOutBtn');
  if (btn) btn.disabled = true;

  try {
    const res = await fetch('/auth/logout', {
      method: 'POST',
      headers: { Accept: 'application/json' },
      credentials: 'same-origin'
    });

    if (!res.ok) throw new Error('logout failed');
  } catch (e) {
    if (btn) btn.disabled = false;
    toast('Connect to the internet to sign out.', 'err');
    return;
  }

  // The response's Clear-Site-Data does this too; repeated here
  // for browsers that ignore it.
  try {
    const regs = await navigator.serviceWorker?.getRegistrations?.() || [];
    await Promise.all(regs.map(r => r.unregister()));
  } catch (e) { /* nothing cached */ }

  try {
    const keys = await caches.keys();
    await Promise.all(keys.filter(k => k.startsWith('splitfinity-')).map(k => caches.delete(k)));
  } catch (e) { /* nothing cached */ }

  window.location.replace('/login?e=out');
}

if (IS_WORKER_BUILD) {
  const signOutBtn = byId('signOutBtn');
  if (signOutBtn) signOutBtn.hidden = false;

  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      checkSession();
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    });
  }
}

Gem.injectDefs();
Gem.hydrate();
Shell.init();
Scenes.init();
Artifacts.mount();
Finale.init();

// If the bill became balanced while the Balance Protocol was
// scrolled out of view, the activation sequence plays once when
// the engine scrolls into view. Re-renders that keep the same
// state never replay it; afterwards the stable Verified state
// simply stays lit.
Shell.onShow(name => {
  if (
    name === 'balance' &&
    pendingIgnition &&
    lastBalanceStatus === 'balanced'
  ) {
    pendingIgnition = false;
    igniteBalance();
  }
});

initializePurchaseDetails();

renderUploads();
renderPeople();
renderItems();

// Opening sequence: the six stones ignite once on load.
(() => {
  const hero = document.querySelector('.hero');

  if (!hero || Shell.reduceMotion()) return;

  hero.classList.add('intro');

  setTimeout(() => hero.classList.remove('intro'), 1800);
})();
