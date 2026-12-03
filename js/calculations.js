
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

  const cents = Math.round(
    (Math.abs(value) + Number.EPSILON) * 100
  );

  if (!Number.isSafeInteger(cents)) {
    throw new Error('Monetary amount is too large');
  }

  return value < 0 ? -cents : cents;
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


// Calculate the complete expense breakdown.
function calculateBill(items, people) {
  const participantNames = [
    ...new Set(people.map(person => person.name))
  ];

  const totals = Object.create(null);
  const breakdown = Object.create(null);

  participantNames.forEach(name => {
    totals[name] = 0;
    breakdown[name] = [];
  });

  let grandTotalCents = 0;
  let unassignedCents = 0;

  const unassignedItems = [];

  items.forEach(item => {
    const itemCents = toCents(item.price);

    grandTotalCents += itemCents;

    // Remove invalid and duplicate assignments.
    // Preserve participant order for predictable splitting.
    const assignedPeople = participantNames.filter(
      name => (item.who || []).includes(name)
    );

    // Track items that have no assigned participants.
    if (assignedPeople.length === 0) {
      unassignedCents += itemCents;

      unassignedItems.push({
        id: item.id,
        name: item.name,
        amountCents: itemCents
      });

      return;
    }

    const shares = splitEqually(
      itemCents,
      assignedPeople.length
    );

    assignedPeople.forEach((name, index) => {
      const shareCents = shares[index];

      totals[name] += shareCents;

      breakdown[name].push({
        itemId: item.id,
        itemName: item.name,
        shareCents: shareCents
      });
    });
  });

  const allocatedCents = Object.values(totals).reduce(
    (sum, amount) => sum + amount,
    0
  );

  const differenceCents =
    grandTotalCents - allocatedCents;

  return {
    totals,
    breakdown,
    grandTotalCents,
    allocatedCents,
    unassignedCents,
    unassignedItems,
    differenceCents,
    isBalanced:
      differenceCents === 0 &&
      unassignedItems.length === 0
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
    calculateBill,
    validateReceipt
  };
}
