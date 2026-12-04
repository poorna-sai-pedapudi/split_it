
// ============================================================
// SPLITFINITY CALCULATION ENGINE
// Perfectly balanced, as all bills should be.
// ============================================================

'use strict';

// Convert a monetary amount into integer cents.
function toCents(amount) {
  if (
    typeof amount !== 'number' &&
    typeof amount !== 'string'
  ) {
    throw new Error('Invalid monetary amount');
  }

  if (
    typeof amount === 'string' &&
    !amount.trim()
  ) {
    throw new Error('Invalid monetary amount');
  }

  const value = Number(amount);

  if (!Number.isFinite(value)) {
    throw new Error('Invalid monetary amount');
  }

  // Strings are parsed digit-by-digit so "1.005" is exact.
  // Numbers are first trimmed to 15 significant digits, which
  // removes binary noise such as 0.1 + 0.2 = 0.30000000000000004.
  const text = typeof amount === 'string'
    ? amount.trim()
    : Number(Math.abs(value).toPrecision(15)).toString();

  const cents = DECIMAL_PATTERN.test(text)
    ? decimalTextToCents(text)
    : Math.round(Math.abs(value) * 100);

  if (!Number.isSafeInteger(cents)) {
    throw new Error('Monetary amount is too large');
  }

  return value < 0 && cents !== 0 ? -cents : cents;
}


// Plain decimal text: optional sign, digits, optional fraction.
// Anything else (exponents, hex) uses the numeric fallback.
const DECIMAL_PATTERN = /^[+-]?(\d+\.?\d*|\.\d+)$/;


// Convert plain decimal text to absolute cents, rounding half up.
// Returns NaN when the result is not a safe integer.
function decimalTextToCents(text) {
  const [whole, fraction = ''] =
    text.replace(/^[+-]/, '').split('.');

  const digits = (fraction + '000').slice(0, 3);

  let cents =
    BigInt(whole || '0') * 100n +
    BigInt(digits.slice(0, 2));

  if (digits[2] >= '5') {
    cents += 1n;
  }

  return cents <= BigInt(Number.MAX_SAFE_INTEGER)
    ? Number(cents)
    : NaN;
}


// Convert integer cents back into a monetary amount.
function fromCents(cents) {
  if (!Number.isSafeInteger(cents)) {
    throw new Error('Invalid cent value');
  }

  return cents / 100;
}


// Format a monetary amount for display.
function formatMoney(cents, currency = 'USD') {
  return new Intl.NumberFormat(
    currency === 'INR' ? 'en-IN' : 'en-US',
    {
      style: 'currency',
      currency: currency
    }
  ).format(fromCents(cents));
}


// Split an integer cent amount equally.
function splitEqually(totalCents, participantCount) {
  if (!Number.isSafeInteger(totalCents)) {
    throw new Error('Invalid total amount');
  }

  if (
    !Number.isSafeInteger(participantCount) ||
    participantCount <= 0
  ) {
    throw new Error('Invalid participant count');
  }

  const sign = totalCents < 0 ? -1 : 1;
  const absoluteTotal = Math.abs(totalCents);

  const baseShare = Math.floor(
    absoluteTotal / participantCount
  );

  const remainder =
    absoluteTotal % participantCount;

  const shares = [];

  for (let i = 0; i < participantCount; i++) {
    const extraCent = i < remainder ? 1 : 0;

    shares.push(
      sign * (baseShare + extraCent) || 0
    );
  }

  return shares;
}


// ── Proportional allocation ──────────────────────────────────

function splitProportionally(totalCents, weights) {

  if (!Number.isSafeInteger(totalCents)) {
    throw new Error('Invalid total amount');
  }

  if (
    !Array.isArray(weights) ||
    weights.length === 0 ||
    weights.some(weight =>
      !Number.isSafeInteger(weight) || weight < 0
    )
  ) {
    throw new Error('Invalid allocation weights');
  }

  const totalWeight = weights.reduce(
    (sum, weight) => sum + BigInt(weight),
    0n
  );

  // If nobody has purchased anything,
  // fall back to equal allocation.

  if (totalWeight === 0n) {
    return splitEqually(
      totalCents,
      weights.length
    );
  }

  const sign = totalCents < 0 ? -1 : 1;

  const amount = BigInt(
    Math.abs(totalCents)
  );

  // Calculate the base shares and fractional remainders.

  const allocations = weights.map((weight, index) => {

    const numerator = amount * BigInt(weight);

    return {
      index,
      share: Number(numerator / totalWeight),
      remainder: numerator % totalWeight
    };

  });

  const allocated = allocations.reduce(
    (sum, entry) => sum + entry.share,
    0
  );

  const remainingCents =
    Math.abs(totalCents) - allocated;

  // Give remaining cents to the largest fractional shares.
  // Participant order breaks ties.

  const ranked = [...allocations].sort((a, b) => {

    if (a.remainder === b.remainder) {
      return a.index - b.index;
    }

    return a.remainder > b.remainder ? -1 : 1;

  });

  for (let i = 0; i < remainingCents; i++) {
    ranked[i].share += 1;
  }

  return allocations.map(
    entry => sign * entry.share || 0
  );
}


// ── Custom allocation validation ─────────────────────────────

function validateCustomAllocation(
  totalCents,
  shares
) {

  if (
    !Number.isSafeInteger(totalCents) ||
    totalCents < 0
  ) {
    throw new Error('Invalid tax amount');
  }

  if (
    !Array.isArray(shares) ||
    shares.length === 0 ||
    shares.some(share =>
      !Number.isSafeInteger(share) || share < 0
    )
  ) {

    return {
      allocatedCents: 0,
      differenceCents: totalCents,
      isBalanced: false
    };

  }

  let allocatedCents = 0;

  for (const share of shares) {
    allocatedCents += share;

    // Stop before the sum loses precision.
    if (!Number.isSafeInteger(allocatedCents)) {
      return {
        allocatedCents: 0,
        differenceCents: totalCents,
        isBalanced: false
      };
    }
  }

  const differenceCents =
    totalCents - allocatedCents;

  return {
    allocatedCents,
    differenceCents,
    isBalanced: differenceCents === 0
  };
}



// ── Custom allocation upkeep ─────────────────────────────────

// Match custom tax shares to the current participants:
// removed participants are dropped, new participants start at 0.
// The UI should call this whenever people are added or removed.
function reconcileCustomShares(shares, participantNames) {
  const current = shares || {};
  const result = Object.create(null);

  participantNames.forEach(name => {
    result[name] =
      Object.prototype.hasOwnProperty.call(current, name)
        ? current[name]
        : 0;
  });

  return result;
}


// ── Complete expense calculation ─────────────────────────────

function calculateBill(items, people) {

  const participantNames = [
    ...new Set(
      people.map(person => person.name)
    )
  ];

  const totals = Object.create(null);
  const breakdown = Object.create(null);
  const productSubtotals = Object.create(null);

  participantNames.forEach(name => {

    totals[name] = 0;
    breakdown[name] = [];
    productSubtotals[name] = 0;

  });

  let grandTotalCents = 0;
  let unassignedCents = 0;

  const unassignedItems = [];
  const allocationErrors = [];


  // Find valid participants for an expense.

  function getAssignedPeople(item) {

    return participantNames.filter(
      name => (item.who || []).includes(name)
    );

  }


  // Record an unallocated expense.

  function recordUnassigned(item, amountCents) {

    unassignedCents += amountCents;

    unassignedItems.push({
      id: item.id,
      name: item.name,
      amountCents
    });

  }


  // Record an individual expense share.

  function recordShare(
    item,
    name,
    shareCents
  ) {

    totals[name] += shareCents;

    breakdown[name].push({
      itemId: item.id,
      itemName: item.name,
      kind: item.kind || 'product',
      shareCents
    });

    if ((item.kind || 'product') === 'product') {

      productSubtotals[name] += shareCents;

    }

  }


  // ── First pass: calculate the grand total ─────────────────

  items.forEach(item => {

    grandTotalCents += toCents(item.price);

  });


  // ── Second pass: products, tips and adjustments ───────────

  items.forEach(item => {

    // Taxes are processed separately.

    if (item.kind === 'tax') return;

    const itemCents = toCents(item.price);

    const assignedPeople =
      getAssignedPeople(item);

    if (!assignedPeople.length) {

      recordUnassigned(item, itemCents);

      return;
    }

    const shares = splitEqually(
      itemCents,
      assignedPeople.length
    );

    assignedPeople.forEach((name, index) => {

      recordShare(
        item,
        name,
        shares[index]
      );

    });

  });


  // ── Third pass: allocate taxes ────────────────────────────

  items.forEach(item => {

    if (item.kind !== 'tax') return;

    const taxCents = toCents(item.price);

    if (!participantNames.length) {

      recordUnassigned(item, taxCents);

      return;
    }

    if (taxCents < 0) {

      allocationErrors.push({
        itemId: item.id,
        type: 'invalid-tax',
        message: 'Tax cannot be negative'
      });

      recordUnassigned(item, taxCents);

      return;
    }

    const method = item.taxMode || 'equal';

    let shares;


    // Method 1: Equal allocation.

    if (method === 'equal') {

      shares = splitEqually(
        taxCents,
        participantNames.length
      );

    }


    // Method 2: Proportional allocation.

    else if (method === 'proportional') {

      const weights = participantNames.map(
        name => Math.max(
          0,
          productSubtotals[name]
        )
      );

      shares = splitProportionally(
        taxCents,
        weights
      );

    }


    // Method 3: Custom allocation.

    else if (method === 'custom') {

      const customAmounts =
        item.customTaxShares || {};

      shares = participantNames.map(name => {

        if (
          !Object.prototype.hasOwnProperty.call(
            customAmounts,
            name
          )
        ) {
          return null;
        }

        return customAmounts[name];

      });

      const validation =
        validateCustomAllocation(
          taxCents,
          shares
        );

      if (!validation.isBalanced) {

        allocationErrors.push({
          itemId: item.id,
          type: 'custom-tax',
          message:
            'Custom tax amounts must match the total tax',
          differenceCents:
            validation.differenceCents
        });

        recordUnassigned(item, taxCents);

        return;
      }

    }


    // Unsupported method.

    else {

      allocationErrors.push({
        itemId: item.id,
        type: 'invalid-tax-method',
        message: 'Unknown tax allocation method'
      });

      recordUnassigned(item, taxCents);

      return;
    }


    // Record the calculated tax shares.

    participantNames.forEach((name, index) => {

      recordShare(
        item,
        name,
        shares[index]
      );

    });

  });


  // ── Final reconciliation ──────────────────────────────────

  const allocatedCents =
    Object.values(totals).reduce(
      (sum, amount) => sum + amount,
      0
    );

  const differenceCents =
    grandTotalCents - allocatedCents;

  return {

    totals,
    breakdown,
    productSubtotals,

    grandTotalCents,
    allocatedCents,
    unassignedCents,
    unassignedItems,

    allocationErrors,
    differenceCents,

    isBalanced:
      differenceCents === 0 &&
      unassignedItems.length === 0 &&
      allocationErrors.length === 0

  };

}


// Compare calculated totals with the original receipt.
function validateReceipt(
  receiptTotalCents,
  calculatedTotalCents
) {
  if (
    !Number.isSafeInteger(receiptTotalCents) ||
    !Number.isSafeInteger(calculatedTotalCents)
  ) {
    throw new Error('Invalid receipt totals');
  }

  const differenceCents =
    receiptTotalCents - calculatedTotalCents;

  return {
    receiptTotalCents,
    calculatedTotalCents,
    differenceCents,
    isBalanced: differenceCents === 0
  };
}


// Export functions for automated Node.js tests.
if (
  typeof module !== 'undefined' &&
  module.exports
) {
  module.exports = {
    toCents,
    fromCents,
    formatMoney,
    splitEqually,
    splitProportionally,
    validateCustomAllocation,
    reconcileCustomShares,
    calculateBill,
    validateReceipt
  };
}
