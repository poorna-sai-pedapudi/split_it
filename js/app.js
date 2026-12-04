
// ── State ──────────────────────────────────────────────────────
let uploads = [];
let uploadMode = 'none';

let people = [
  { name: 'Syed', color: '#f97316' },
  { name: 'Nitheesh', color: '#38bdf8' },
  { name: 'Harish', color: '#a3e636' },
  { name: 'Divya', color: '#fbbf24' },
  { name: 'Subham', color: '#c084fc' },
  { name: 'Mouli', color: '#f472b6' }
];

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
  '#f97316',
  '#38bdf8',
  '#a3e635',
  '#fbbf24',
  '#c084fc',
  '#f472b6',
  '#34d399',
  '#fb7185'
];

// ── Helpers ────────────────────────────────────────────────────

function esc(s) {
  return String(s || '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function getItem(id) {
  return items.find(x => x.id === id);
}

function toast(msg, type = '') {
  const el = document.getElementById('toast');

  el.textContent = msg;
  el.className = `toast ${type} show`;

  clearTimeout(el._t);

  el._t = setTimeout(() => {
    el.className = 'toast';
  }, 3200);
}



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

  const error = document.getElementById(
    'purchaseDateError'
  );

  const calendar = document.getElementById(
    'purchaseCalendar'
  );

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

  document.getElementById(
    'purchaseDateInput'
  ).value = formatPurchaseDate(value);

  updatePurchaseDate(
    formatPurchaseDate(value)
  );
}


function updateFilenamePreview() {

  const preview = document.getElementById(
    'pdfFilenamePreview'
  );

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
  document.getElementById('fileInput').click();
}

document.getElementById('fileInput').addEventListener(
  'change',
  async e => {
    await addFiles(Array.from(e.target.files || []));
    e.target.value = '';
  }
);

const dz = document.getElementById('dropZone');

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
  const pdfs = files.filter(
    f => f.type === 'application/pdf'
  );

  const imgs = files.filter(
    f => f.type !== 'application/pdf'
  );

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

    for (const f of imgs) {
      const dataUrl = await toDataURL(f);

      uploads.push({
        name: f.name,
        b64: dataUrl.split(',')[1],
        type: f.type || 'image/jpeg',
        dataUrl,
        size: f.size || 0
      });
    }

    renderUploads();
  }
}

function clearUploads() {
  uploads = [];
  uploadMode = 'none';

  renderUploads();
}

function removeUpload(i) {
  uploads.splice(i, 1);

  if (!uploads.length) {
    uploadMode = 'none';
  }

  renderUploads();
}

function renderUploads() {
  const has = uploads.length > 0;

  document.getElementById('scanBtn').disabled = !has;
  document.getElementById('clearBtn').disabled = !has;

  document.getElementById('queueMeta').textContent =
    !has
      ? ''
      : uploadMode === 'pdf'
        ? '1 PDF queued'
        : `${uploads.length} image(s) queued`;

  const list = document.getElementById('fileList');

  if (!has) {
    list.style.display = 'none';
    list.innerHTML = '';
    return;
  }

  list.style.display = 'flex';

  list.innerHTML = uploads.map((u, i) => {
    const isPdf = u.type === 'application/pdf';

    const thumb = isPdf
      ? `<div class="thumb">📄</div>`
      : `<div class="thumb">
           <img src="${u.dataUrl}" alt="">
         </div>`;

    return `
      <div class="file-row">
        <div class="file-left">
          ${thumb}

          <div>
            <div class="fname">
              ${esc(u.name)}
            </div>

            <div class="fmeta">
              ${isPdf ? 'PDF' : 'IMG'} ·
              ${(u.size / 1024).toFixed(0)} KB
            </div>
          </div>
        </div>

        <button
          class="btn btn-ghost btn-sm"
          onclick="removeUpload(${i})"
        >
          Remove
        </button>
      </div>
    `;
  }).join('');
}

// ── Receipt scanning ───────────────────────────────────────────

async function scanReceipt() {
  if (!uploads.length) {
    toast('Add a receipt first', 'err');
    return;
  }

  const btn = document.getElementById('scanBtn');
  const st = document.getElementById('scanSt');

  btn.disabled = true;

  st.innerHTML =
    '<span class="spinner"></span>Asking Gemini…';

  st.className = 'scan-st';

  try {
    let endpoint;
    let payload;

    if (
      uploadMode === 'images' &&
      uploads.length > 1
    ) {
      endpoint = '/parse_multi';

      payload = {
        images: uploads.map(u => ({
          image_b64: u.b64,
          media_type: u.type
        }))
      };

    } else {
      endpoint = '/parse';

      payload = {
        image_b64: uploads[0].b64,
        media_type: uploads[0].type
      };
    }

    const res = await fetch(endpoint, {
      method: 'POST',

      headers: {
        'Content-Type': 'application/json'
      },

      body: JSON.stringify(payload)
    });

    const json = await res.json();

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

    document.getElementById(
    'storeNameInput'
    ).value = storeInfo.store;

    updateFilenamePreview();

    renderStoreStrip();
    renderItems();

    st.textContent = `✓ ${items.length} items found`;
    st.className = 'scan-st ok';

    toast(
      `Scanned ${items.length} items!`,
      'ok2'
    );

  } catch (e) {
    st.textContent = `✕ ${e.message}`;
    st.className = 'scan-st err';

    toast(e.message, 'err');

  } finally {
    btn.disabled = false;
  }
}

// ── Store information ──────────────────────────────────────────

function renderStoreStrip() {
  const el = document.getElementById('storeStrip');
  const s = storeInfo;

  if (!s.store && !s.total) {
    el.style.display = 'none';
    return;
  }

  const parts = [];

  if (s.store) {
    parts.push(`
      <span class="sl">STORE</span>
      <span class="sv">${esc(s.store)}</span>
    `);
  }

  if (s.total) {
    parts.push(`
      <span class="sl">TOTAL</span>
      <span class="sv">$${s.total.toFixed(2)}</span>
    `);
  }

  if (s.tax) {
    parts.push(`
      <span class="sl">TAX</span>
      <span class="sv">$${s.tax.toFixed(2)}</span>
    `);
  }

  if (s.discount) {
    parts.push(`
      <span class="sl">SAVED</span>

      <span class="sv" style="color:var(--green)">
        $${s.discount.toFixed(2)}
      </span>
    `);
  }

  if (s.tip) {
    parts.push(`
      <span class="sl">TIP</span>
      <span class="sv">$${s.tip.toFixed(2)}</span>
    `);
  }

  el.innerHTML = parts.join(
    '<span class="sdiv"></span>'
  );

  el.style.display = 'flex';
}

// ── Participants ───────────────────────────────────────────────

function addPerson() {
  const inp = document.getElementById('personInput');

  const name = inp.value.trim();

  if (!name) return;

  if (
    people.find(
      p => p.name.toLowerCase() === name.toLowerCase()
    )
  ) {
    return;
  }

  people.push({
    name,
    color: COLORS[people.length % COLORS.length]
  });

  inp.value = '';

  normalizeAssignments();
  renderPeople();
  renderItems();
}

function removePerson(i) {
  people.splice(i, 1);

  normalizeAssignments();
  renderPeople();
  renderItems();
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

    it.who = (it.who || []).filter(
      n => names.includes(n)
    );

    it.lastWho = (it.lastWho || []).filter(
      n => names.includes(n)
    );

    if (!it.who.length) {
      it.who = [...names];
    }
  });
}

function renderPeople() {
  const el = document.getElementById('peoplePills');

  el.innerHTML = '';

  people.forEach((p, i) => {
    const d = document.createElement('div');

    d.className = 'p-chip';
    d.style.background = p.color + '14';

    d.innerHTML = `
      <span
        class="pdot"
        style="
          background:${p.color};
          box-shadow:0 0 6px ${p.color}88
        "
      ></span>

      <span>${esc(p.name)}</span>

      <button
        class="p-rm"
        onclick="removePerson(${i})"
      >
        ✕
      </button>
    `;

    el.appendChild(d);
  });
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

  if (idx !== -1) {
    if (it.who.length > 1) {
      it.lastWho = [...it.who];
      it.who.splice(idx, 1);
    }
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
      restore && restore.length
        ? restore
        : [people[0]?.name].filter(Boolean);

  } else {
    if (it.who.length !== people.length) {
      it.lastWho = [...it.who];
    }

    it.who = people.map(p => p.name);
  }

  updateItemChips(itemId);
  renderSummary();
}

function updateItemChips(itemId) {
  const it = getItem(itemId);

  const card = document.querySelector(
    `.item-card[data-id="${itemId}"]`
  );

  if (!it || !card) return;

  const allOn = it.who.length === people.length;

  const ac = card.querySelector('[data-all]');

  if (ac) {
    ac.className =
      `all-chip${allOn ? ' on' : ''}`;
  }

  card.querySelectorAll(
    '.a-chip[data-person]'
  ).forEach(chip => {
    const pName = chip.dataset.person;

    const p = people.find(
      x => x.name === pName
    );

    if (!p) return;

    const on = it.who.includes(pName);

    chip.className =
      `a-chip${on ? ' on' : ''}`;

    chip.style.borderColor =
      on ? p.color + '60' : '';

    chip.style.background =
      on ? p.color + '18' : '';

    chip.style.color =
      on ? 'var(--text)' : '';

    const dot = chip.querySelector('.cdot');

    if (dot) {
      dot.style.background =
        on ? p.color : 'var(--text-dim)';

      dot.style.boxShadow =
        on ? `0 0 5px ${p.color}88` : 'none';
    }
  });
}

// ── Render receipt items ───────────────────────────────────────

function renderItems() {
  const el = document.getElementById('itemsList');

  if (!items.length) {
    el.innerHTML = `
      <div
        style="
          font-size:12px;
          color:var(--text-dim);
          font-family:var(--mono);
          padding:6px 0 10px
        "
      >
        No items yet — scan a receipt or add manually below.
      </div>
    `;

    renderSummary();
    return;
  }

  el.innerHTML = items.map(it => {
    const allOn =
      it.who.length === people.length;

    const chips = people.map(p => {
      const on = it.who.includes(p.name);

      return `
        <span
          class="a-chip${on ? ' on' : ''}"
          data-person="${esc(p.name)}"
          data-item="${it.id}"

          style="${
            on
              ? `border-color:${p.color}60;
                 background:${p.color}18;
                 color:var(--text)`
              : ''
          }"
        >
          <span
            class="cdot"

            style="
              background:${
                on ? p.color : 'var(--text-dim)'
              };

              box-shadow:${
                on ? `0 0 5px ${p.color}88` : 'none'
              }
            "
          ></span>

          ${esc(p.name)}
        </span>
      `;
    }).join('');

    const qtyRow =
      it.qty > 1 && !it.splitChild

        ? `
          <div class="item-meta">
            <span class="qty-badge">
              ×${it.qty}
            </span>

            <button
              class="split-btn"
              data-split="${it.id}"
            >
              ⋮ Split into ${it.qty}
            </button>
          </div>
        `

        : it.splitChild

          ? `
            <div class="split-label">
              ↳ split row
            </div>
          `

          : '';

    return `
      <div
        class="item-card"
        data-id="${it.id}"
      >
        <div class="item-grid">
          <div>
            <input
              class="iname"
              data-id="${it.id}"
              value="${esc(it.name)}"

              style="${
                it.splitChild
                  ? 'color:var(--text-mid);font-size:13px'
                  : ''
              }"
            />

            ${qtyRow}

            ${it.kind === 'tax' ? `

                <div class="tax-item-note">

                    Tax allocation:

                    ${
                    it.taxMode === 'proportional'

                        ? 'Proportional'

                        : it.taxMode === 'custom'

                        ? 'Custom'

                        : 'Equal split'
                    }

                </div>

            ` : `

                <div class="assign-row">

                    <span
                        class="all-chip${allOn ? ' on' : ''}"
                        data-all="${it.id}"
                    >
                        ALL
                    </span>

                    ${chips}

                </div>

            `}
          </div>

          <div class="price-wrap">
            <span class="sym">$</span>

            <input
              class="inp-price"
              type="number"
              step="0.01"
              data-id="${it.id}"
              value="${it.price.toFixed(2)}"
            />
          </div>

          <button
            class="btn-icon"
            data-del="${it.id}"
          >
            ✕
          </button>
        </div>
      </div>
    `;
  }).join('');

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

document.getElementById('itemsList').addEventListener(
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
  items = items.filter(
    x => x.id !== id
  );

  renderItems();
}

// ── Manual item entry ──────────────────────────────────────────

function addManualItem() {
  const nameEl = document.getElementById('newItemName');
  const priceEl = document.getElementById('newItemPrice');

  const name = nameEl.value.trim();

  if (!name) return;

  items.push({
    id: nextId++,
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

  nameEl.value = '';
  priceEl.value = '';

  renderItems();
}


// ── Balance Protocol ───────────────────────────────────────────

function renderBalanceProtocol(result) {

  if (!items.length && !storeInfo.total) {
    return '';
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

  let status;
  let title;
  let message;

  // Determine the overall balance status.

  if (!allocationBalanced) {

  status = 'error';
  title = 'Balance Disturbed';

  const allocationError =
    result.allocationErrors?.[0];

  if (allocationError) {

    message = allocationError.message;

  } else {

    message =
      'Some items are not fully assigned. Review the allocations.';

  }

  } else if (
    hasReceiptTotal &&
    !receiptBalanced
  ) {

    status = 'error';
    title = 'Balance Disturbed';

    const difference =
      receiptValidation.differenceCents;

    message = difference > 0
      ? `${formatMoney(difference)} is missing from the calculated bill.`
      : `${formatMoney(Math.abs(difference))} exceeds the original receipt total.`;

  } else if (hasReceiptTotal) {

    status = 'balanced';
    title = 'Perfectly Balanced';

    message =
      'As all bills should be.';

  } else {

    status = 'neutral';
    title = 'Allocations Balanced';

    message =
      'All items are allocated. No original receipt total is available.';

  }

  const receiptDifference = receiptValidation
    ? receiptValidation.differenceCents
    : null;

  const stoneColors = [
    '#499BFF',
    '#FFD84B',
    '#FF5151',
    '#B76AFF',
    '#41E58A',
    '#FF963D'
  ];

  return `
    <section class="balance-protocol ${status}">

      <div class="balance-header">

        <span class="balance-label">
          ∞ THE BALANCE PROTOCOL
        </span>

        <span class="balance-status">
          ${status === 'balanced'
            ? 'VERIFIED'
            : status === 'error'
              ? 'REVIEW'
              : 'MANUAL'}
        </span>

      </div>

      <div class="balance-core">

        <div class="balance-symbol">
          ∞
        </div>

        <div class="infinity-stones">

          ${stoneColors.map(color => `
            <span
              class="infinity-stone"
              style="--stone-color:${color}"
            ></span>
          `).join('')}

        </div>

        <h3 class="balance-title">
          ${title}
        </h3>

        <p class="balance-message">
          ${esc(message)}
        </p>

      </div>

      <div class="balance-details">

        <div class="balance-row">
          <span>Original receipt total</span>
          <strong>
            ${hasReceiptTotal
              ? formatMoney(receiptTotalCents)
              : 'Not available'}
          </strong>
        </div>

        <div class="balance-row">
          <span>Calculated bill total</span>
          <strong>
            ${formatMoney(grandTotalCents)}
          </strong>
        </div>

        <div class="balance-row">
          <span>Participant allocations</span>
          <strong>
            ${formatMoney(allocatedCents)}
          </strong>
        </div>

        <div class="balance-row balance-divider">
          <span>Receipt difference</span>

          <strong class="${
            receiptDifference === null
              ? ''
              : receiptDifference === 0
                ? 'balance-positive'
                : 'balance-negative'
          }">

            ${receiptDifference === null
              ? 'N/A'
              : formatMoney(receiptDifference)}

          </strong>
        </div>

        <div class="balance-row">
          <span>Allocation difference</span>

          <strong class="${
            differenceCents === 0
              ? 'balance-positive'
              : 'balance-negative'
          }">

            ${formatMoney(differenceCents)}

          </strong>
        </div>

        <div class="balance-row">
          <span>Unassigned items</span>

          <strong class="${
            unassignedItems.length === 0
              ? 'balance-positive'
              : 'balance-negative'
          }">

            ${unassignedItems.length}

          </strong>
        </div>

      </div>

    </section>
  `;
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

  return `
    <details
      class="expense-accordion receipt-accordion"
      data-section="receipt"
      ${isOpen ? 'open' : ''}
    >

      <summary class="expense-accordion-header">

        <div class="expense-header-left">

          <span class="receipt-summary-icon">
            ▤
          </span>

          <div>
            <div class="expense-section-title">
              All receipt items
            </div>

            <div class="expense-section-meta">
              ${items.filter(it =>
                (it.kind || 'product') === 'product'
              ).length} items
            </div>
          </div>

        </div>

        <div class="expense-header-right">

          <strong class="expense-section-total">
            ${formatMoney(result.grandTotalCents)}
          </strong>

          <span class="accordion-chevron"></span>

        </div>

      </summary>

      <div class="expense-accordion-content">

        ${items.map(item => {

          const assignedPeople = people.filter(
            person => (item.who || []).includes(person.name)
          );

          return `
            <div class="expense-detail-row">

              <div class="expense-detail-info">

                <span class="expense-item-name">
                  ${esc(item.name)}
                </span>

                <span class="expense-item-meta">
                  ${assignedPeople.length
                    ? esc(
                        assignedPeople
                          .map(person => person.name)
                          .join(', ')
                      )
                    : 'Unassigned'}
                </span>

              </div>

              <span class="expense-item-amount">
                ${formatMoney(toCents(item.price))}
              </span>

            </div>
          `;

        }).join('')}

        <div class="expense-detail-footer">

          <span>Receipt items total</span>

          <strong>
            ${formatMoney(result.grandTotalCents)}
          </strong>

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

    return `
      <details
        class="expense-accordion participant-accordion"
        data-section="${esc(sectionKey)}"
        style="--person-color:${person.color}"
        ${isOpen ? 'open' : ''}
      >

        <summary class="expense-accordion-header">

          <div class="expense-header-left">

            <span class="participant-stone"></span>

            <div>

              <div class="expense-section-title">
                ${esc(person.name)}
              </div>

              <div class="expense-section-meta">
                ${details.itemCount} ${itemLabel}
              </div>

            </div>

          </div>

          <div class="expense-header-right">

            <strong class="participant-expense-total">
              ${formatMoney(totalCents)}
            </strong>

            <span class="accordion-chevron"></span>

          </div>

        </summary>

        <div class="expense-accordion-content">

          ${details.products.length
            ? details.products.map(item => `

                <div class="expense-detail-row">

                  <span class="expense-item-name">
                    ${esc(item.itemName)}
                  </span>

                  <span class="expense-item-amount">
                    ${formatMoney(item.shareCents)}
                  </span>

                </div>

              `).join('')
            : `
              <div class="expense-empty">
                No purchased items.
              </div>
            `
          }

          <div class="expense-detail-footer">

            <span>Items subtotal</span>

            <strong>
              ${formatMoney(details.subtotalCents)}
            </strong>

          </div>

          ${details.adjustments.map(item => `

            <div class="expense-adjustment-row">

              <span>
                ${esc(
                  getItemKind(item.itemId) === 'tax'
                    ? 'Tax share'
                    : getItemKind(item.itemId) === 'tip'
                      ? 'Tip share'
                      : item.itemName
                )}
              </span>

              <span>
                ${formatMoney(item.shareCents)}
              </span>

            </div>

          `).join('')}

          <div class="expense-detail-footer expense-final-total">

            <span>Total amount</span>

            <strong style="color:var(--person-color)">
              ${formatMoney(totalCents)}
            </strong>

          </div>

        </div>

      </details>
    `;

  }).join('');
}


// ── Preserve accordion state ─────────────────────────────────

function initializeExpenseAccordions() {

  const wrap = document.getElementById('summaryWrap');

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

  const button = document.getElementById(
    'toggleExpenseSections'
  );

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

      <strong>
        ${formatMoney(status.allocatedCents)}
      </strong>

    </div>

    <div class="tax-status-row">

      <span>Tax difference</span>

      <strong class="${
        status.valid
          ? 'tax-valid'
          : 'tax-invalid'
      }">

        ${formatMoney(status.differenceCents)}

      </strong>

    </div>

    <div class="tax-status-message ${
      status.valid
        ? 'tax-valid'
        : 'tax-invalid'
    }">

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

    const statusEl = document.getElementById(
      `taxStatus-${item.id}`
    );

    if (statusEl) {

      statusEl.innerHTML =
        renderTaxAllocationStatus(item, result);

    }

  });
}


// ── Render complete tax allocation interface ──────────────────

function renderTaxAllocation(result) {

  const wrap = document.getElementById(
    'taxAllocationWrap'
  );

  if (!wrap) return;

  const taxItems = items.filter(
    item => item.kind === 'tax'
  );

  if (!taxItems.length) {

    wrap.innerHTML = '';

    return;
  }

  wrap.innerHTML = `

    <div class="card tax-allocation-card">

      <div class="sec-label">

        <span class="sec-num gold">05</span>

        <span class="sec-tag">
          Tax Allocation
        </span>

      </div>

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

          <section class="tax-allocation-block">

            <div class="tax-overview">

              <div class="tax-overview-box">

                <span>Assigned items subtotal</span>

                <strong>
                  ${formatMoney(subtotalCents)}
                </strong>

              </div>

              <div class="tax-overview-box">

                <span>${esc(item.name)}</span>

                <strong class="tax-highlight">
                  ${formatMoney(taxCents)}
                </strong>

              </div>

            </div>

            <label class="tax-method-label"
              for="taxMode-${item.id}">

              How should tax be divided?

            </label>

            <select
              class="tax-method-select"
              id="taxMode-${item.id}"
              onchange="setTaxMode(
                ${item.id},
                this.value
              )"
            >

              <option value="equal"
                ${mode === 'equal' ? 'selected' : ''}>
                Equal split
              </option>

              <option value="proportional"
                ${mode === 'proportional' ? 'selected' : ''}>
                Proportional to spending
              </option>

              <option value="custom"
                ${mode === 'custom' ? 'selected' : ''}>
                Custom amounts
              </option>

            </select>

            <p class="tax-method-description">

              ${
                mode === 'equal'

                  ? 'Tax is divided equally among all participants.'

                  : mode === 'proportional'

                    ? 'Tax is divided according to each participant’s purchased item subtotal. If all spending is zero, tax is split equally.'

                    : 'Enter the exact tax amount for each participant.'
              }

            </p>

            <div class="tax-table-heading">

              <span>Participant</span>

              <span>Tax share</span>

            </div>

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

                <div class="tax-person-row">

                  <div class="tax-person-info">

                    <span
                      class="tax-person-dot"
                      style="--person-color:${person.color}"
                    ></span>

                    <div>

                      <div class="tax-person-name">
                        ${esc(person.name)}
                      </div>

                      <div class="tax-person-subtotal">

                        Subtotal:
                        ${formatMoney(subtotal)}

                      </div>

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
                        oninput="updateCustomTaxShare(
                          ${item.id},
                          ${index},
                          this.value
                        )"
                      />

                    </div>

                  ` : `

                    <strong
                      class="tax-share-amount"
                      style="color:${person.color}"
                    >

                      ${formatMoney(calculatedShare)}

                    </strong>

                  `}

                </div>

              `;

            }).join('')}

            ${mode === 'custom' ? `

              <button
                type="button"
                class="tax-reset-btn"
                onclick="resetCustomTaxShares(${item.id})"
              >
                Reset to equal amounts
              </button>

            ` : ''}

            <div
              class="tax-status-panel"
              id="taxStatus-${item.id}"
              aria-live="polite"
            >

              ${renderTaxAllocationStatus(item, result)}

            </div>

          </section>

        `;

      }).join('')}

    </div>

  `;
}


// ── Expense summary ───────────────────────────────────────────

function renderSummary(preserveTaxInputs = false) {

  const wrap = document.getElementById('summaryWrap');

  if (
    !people.length &&
    !items.length &&
    !storeInfo.total
  ) {
    wrap.innerHTML = '';
    return;
  }

  // Calculate all amounts using the calculation engine.
  const result = calculateBill(items, people);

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

  wrap.innerHTML = `

    ${renderBalanceProtocol(result)}

    <div class="summary">

      <div class="expense-summary-heading">

        <div>

          <div class="sum-lbl">
            // Expense Summary
          </div>

          <div class="expense-summary-store">
            ${esc(storeInfo.store || 'Current Bill')}
          </div>

          <div class="expense-section-meta">
            ${items.length} item(s) ·
            ${people.length} participant(s)
          </div>

        </div>

        <div class="expense-summary-amount">

          <span class="expense-section-meta">
            TOTAL BILL
          </span>

          <strong>
            ${formatMoney(grandTotal)}
          </strong>

        </div>

      </div>


      ${renderReceiptBreakdown(result)}


      ${people.length ? `

        <div class="participant-section-heading">

          <span>Individual breakdown</span>

          <button
            type="button"
            class="accordion-toggle-btn"
            id="toggleExpenseSections"
            onclick="toggleAllExpenseSections()"
          >
            Expand all
          </button>

        </div>

        ${renderParticipantBreakdowns(result)}

      ` : ''}


      <div class="expense-allocated-total">

        <span>Total allocated</span>

        <strong>
          ${formatMoney(result.allocatedCents)}
        </strong>

      </div>


      ${renderExportControls(result)}

    </div>
  `;

  initializeExpenseAccordions();
}

// ── Application initialization ─────────────────────────────────

initializePurchaseDetails();

renderUploads();
renderPeople();
renderItems();
