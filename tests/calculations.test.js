
const assert = require('node:assert/strict');

const {
  toCents,
  fromCents,
  formatMoney,
  splitEqually,
  splitProportionally,
  validateCustomAllocation,
  reconcileCustomShares,
  calculateBill,
  validateReceipt
} = require('../js/calculations.js');


// Test 1: Currency conversion.
assert.equal(toCents(10.50), 1050);
assert.equal(toCents(1.005), 101);
assert.equal(toCents(0.1 + 0.2), 30);
assert.equal(toCents(0), 0);
assert.equal(toCents(-5.25), -525);
assert.equal(fromCents(1050), 10.50);

assert.throws(() => toCents('invalid'));
assert.throws(() => toCents(''));
assert.throws(() => toCents(Infinity));

console.log('PASS: Currency conversion');


// Test 2: Equal splitting.
assert.deepEqual(
  splitEqually(1000, 2),
  [500, 500]
);

console.log('PASS: Equal splitting');


// Test 3: Remainder distribution.
assert.deepEqual(
  splitEqually(1000, 3),
  [334, 333, 333]
);

assert.deepEqual(
  splitEqually(10000, 6),
  [1667, 1667, 1667, 1667, 1666, 1666]
);

console.log('PASS: Remainder distribution');


// Test 4: Very small amounts.
assert.deepEqual(
  splitEqually(2, 3),
  [1, 1, 0]
);

assert.deepEqual(
  splitEqually(0, 3),
  [0, 0, 0]
);

console.log('PASS: Small and zero amounts');


// Test 5: Negative amounts (discounts).
assert.deepEqual(
  splitEqually(-1000, 3),
  [-334, -333, -333]
);

console.log('PASS: Discount splitting');


// Test 6: Invalid input.
assert.throws(() => splitEqually(1000, 0));
assert.throws(() => splitEqually(1000, -1));
assert.throws(() => splitEqually(1000, 2.5));
assert.throws(() => splitEqually(10.5, 2));

console.log('PASS: Invalid input handling');


// Test 7: Complete bill calculation.
const people = [
  { name: 'A' },
  { name: 'B' },
  { name: 'C' }
];

const items = [
  {
    id: 1,
    name: 'Milk',
    price: 6,
    who: ['A', 'B', 'C']
  },
  {
    id: 2,
    name: 'Chicken',
    price: 12,
    who: ['A', 'B']
  },
  {
    id: 3,
    name: 'Chips',
    price: 3,
    who: ['C']
  }
];

const result = calculateBill(items, people);

assert.equal(result.totals.A, 800);
assert.equal(result.totals.B, 800);
assert.equal(result.totals.C, 500);

assert.equal(result.grandTotalCents, 2100);
assert.equal(result.allocatedCents, 2100);
assert.equal(result.differenceCents, 0);
assert.equal(result.isBalanced, true);

console.log('PASS: Complete bill calculation');


// Test 8: Unassigned items.
const unassignedResult = calculateBill(
  [
    {
      id: 1,
      name: 'Milk',
      price: 5,
      who: []
    }
  ],
  people
);

assert.equal(unassignedResult.unassignedCents, 500);
assert.equal(unassignedResult.differenceCents, 500);
assert.equal(unassignedResult.isBalanced, false);

console.log('PASS: Unassigned item detection');


// Test 9: Duplicate and invalid participants.
const duplicateResult = calculateBill(
  [
    {
      id: 1,
      name: 'Pizza',
      price: 10,
      who: ['A', 'A', 'B', 'Unknown']
    }
  ],
  people
);

assert.equal(duplicateResult.totals.A, 500);
assert.equal(duplicateResult.totals.B, 500);
assert.equal(duplicateResult.totals.C, 0);
assert.equal(duplicateResult.isBalanced, true);

console.log('PASS: Participant validation');


// Test 10: Receipt reconciliation.
const matched = validateReceipt(2100, 2100);

assert.equal(matched.isBalanced, true);

const mismatched = validateReceipt(2200, 2100);

assert.equal(mismatched.isBalanced, false);
assert.equal(mismatched.differenceCents, 100);

console.log('PASS: Receipt reconciliation');


// Test 11: Currency formatting.
assert.equal(formatMoney(1050, 'USD'), '$10.50');
assert.equal(formatMoney(1050, 'INR'), '₹10.50');

console.log('PASS: Currency formatting');


// Test 12: Verify many amount/count combinations.
for (let amount = 0; amount <= 1000; amount++) {
  for (let count = 1; count <= 20; count++) {
    const shares = splitEqually(amount, count);

    const total = shares.reduce(
      (sum, share) => sum + share,
      0
    );

    assert.equal(total, amount);
    assert.equal(shares.length, count);

    assert.ok(
      Math.max(...shares) - Math.min(...shares) <= 1
    );
  }
}

console.log('PASS: 20,020 allocation combinations');


// ============================================================
// ADVANCED TAX ALLOCATION TESTS
// ============================================================


// Test 13: Proportional allocation.

assert.deepEqual(
  splitProportionally(
    1000,
    [6000, 3000, 1000]
  ),
  [600, 300, 100]
);

console.log('PASS: Proportional allocation');


// Test 14: Proportional rounding.

assert.deepEqual(
  splitProportionally(
    1001,
    [6000, 3000, 1000]
  ),
  [601, 300, 100]
);

console.log('PASS: Proportional rounding');


// Test 15: Equal fallback for zero spending.

assert.deepEqual(
  splitProportionally(
    1000,
    [0, 0, 0]
  ),
  [334, 333, 333]
);

console.log('PASS: Zero spending fallback');


// Test 16: Participant with no purchased items.

assert.deepEqual(
  splitProportionally(
    1000,
    [6000, 4000, 0]
  ),
  [600, 400, 0]
);

console.log('PASS: Zero spending participant');


// Test 17: Invalid proportional inputs.

assert.throws(() =>
  splitProportionally(1000, [])
);

assert.throws(() =>
  splitProportionally(1000, [10, -5])
);

assert.throws(() =>
  splitProportionally(1000, [1.5, 2])
);

console.log('PASS: Invalid proportional inputs');


// Test 18: Custom allocation validation.

assert.equal(
  validateCustomAllocation(
    1000,
    [500, 300, 200]
  ).isBalanced,
  true
);

assert.equal(
  validateCustomAllocation(
    1000,
    [400, 300, 200]
  ).differenceCents,
  100
);

assert.equal(
  validateCustomAllocation(
    1000,
    [500, 400, 300]
  ).differenceCents,
  -200
);

assert.equal(
  validateCustomAllocation(
    1000,
    [1200, -200, 0]
  ).isBalanced,
  false
);

console.log('PASS: Custom allocation validation');


// Shared test bill.

const taxPeople = [
  { name: 'A' },
  { name: 'B' },
  { name: 'C' }
];

const taxItems = [
  {
    id: 101,
    name: 'Product A',
    kind: 'product',
    price: 60,
    who: ['A']
  },
  {
    id: 102,
    name: 'Product B',
    kind: 'product',
    price: 30,
    who: ['B']
  },
  {
    id: 103,
    name: 'Product C',
    kind: 'product',
    price: 10,
    who: ['C']
  },
  {
    id: 104,
    name: 'Tax',
    kind: 'tax',
    price: 10,
    who: ['A', 'B', 'C'],
    taxMode: 'equal'
  }
];


// Test 19: Complete equal tax bill.

const equalTaxResult = calculateBill(
  taxItems,
  taxPeople
);

assert.equal(equalTaxResult.totals.A, 6334);
assert.equal(equalTaxResult.totals.B, 3333);
assert.equal(equalTaxResult.totals.C, 1333);

assert.equal(equalTaxResult.grandTotalCents, 11000);
assert.equal(equalTaxResult.allocatedCents, 11000);
assert.equal(equalTaxResult.isBalanced, true);

console.log('PASS: Complete equal tax bill');


// Test 20: Complete proportional tax bill.

const proportionalTaxItems = taxItems.map(item => ({
  ...item,
  taxMode: item.kind === 'tax'
    ? 'proportional'
    : undefined
}));

const proportionalTaxResult = calculateBill(
  proportionalTaxItems,
  taxPeople
);

assert.equal(proportionalTaxResult.totals.A, 6600);
assert.equal(proportionalTaxResult.totals.B, 3300);
assert.equal(proportionalTaxResult.totals.C, 1100);

assert.equal(proportionalTaxResult.isBalanced, true);

console.log('PASS: Complete proportional tax bill');


// Test 21: Complete custom tax bill.

const customTaxItems = taxItems.map(item => ({
  ...item,
  taxMode: item.kind === 'tax'
    ? 'custom'
    : undefined,
  customTaxShares: {
    A: 500,
    B: 300,
    C: 200
  }
}));

const customTaxResult = calculateBill(
  customTaxItems,
  taxPeople
);

assert.equal(customTaxResult.totals.A, 6500);
assert.equal(customTaxResult.totals.B, 3300);
assert.equal(customTaxResult.totals.C, 1200);

assert.equal(customTaxResult.isBalanced, true);

console.log('PASS: Complete custom tax bill');


// Test 22: Incorrect custom tax amounts.

const invalidCustomItems = customTaxItems.map(item => ({
  ...item,
  customTaxShares: {
    A: 400,
    B: 300,
    C: 200
  }
}));

const invalidTaxResult = calculateBill(
  invalidCustomItems,
  taxPeople
);

assert.equal(invalidTaxResult.isBalanced, false);
assert.equal(invalidTaxResult.allocationErrors.length, 1);
assert.equal(
  invalidTaxResult.allocationErrors[0].differenceCents,
  100
);

console.log('PASS: Incorrect custom allocation detection');


// Test 23: Product subtotals exclude tax.

assert.equal(
  proportionalTaxResult.productSubtotals.A,
  6000
);

assert.equal(
  proportionalTaxResult.productSubtotals.B,
  3000
);

assert.equal(
  proportionalTaxResult.productSubtotals.C,
  1000
);

console.log('PASS: Tax excluded from product subtotals');


// Test 24: Participant removal invalidates custom tax.

const removedParticipantResult = calculateBill(
  customTaxItems,
  [
    { name: 'A' },
    { name: 'B' }
  ]
);

assert.equal(
  removedParticipantResult.isBalanced,
  false
);

assert.equal(
  removedParticipantResult.allocationErrors.length,
  1
);

console.log('PASS: Participant removal validation');


// Test 25: Tax position does not affect calculation.

const taxFirst = [
  taxItems[3],
  ...taxItems.slice(0, 3)
].map(item => ({
  ...item,
  taxMode: item.kind === 'tax'
    ? 'proportional'
    : undefined
}));

const taxFirstResult = calculateBill(
  taxFirst,
  taxPeople
);

assert.equal(taxFirstResult.totals.A, 6600);
assert.equal(taxFirstResult.totals.B, 3300);
assert.equal(taxFirstResult.totals.C, 1100);

assert.equal(taxFirstResult.isBalanced, true);

console.log('PASS: Tax processing order independence');


// Test 26: Proportional allocation combinations.

for (let amount = 0; amount <= 1000; amount++) {

  for (let weight = 1; weight <= 20; weight++) {

    const shares = splitProportionally(
      amount,
      [weight, weight + 1, weight + 2]
    );

    assert.equal(
      shares.reduce((sum, share) => sum + share, 0),
      amount
    );

    assert.ok(
      shares.every(
        share =>
          Number.isSafeInteger(share) &&
          share >= 0
      )
    );

  }

}

console.log(
  'PASS: 20,020 proportional allocation combinations'
);


// Test 27: Exact decimal parsing.

assert.equal(toCents('1.005'), 101);
assert.equal(toCents('1.004'), 100);
assert.equal(toCents('  12.5 '), 1250);
assert.equal(toCents('.99'), 99);
assert.equal(toCents('7.'), 700);
assert.equal(toCents('-2.345'), -235);
assert.equal(toCents(2.675), 268);
assert.equal(toCents(1.15), 115);
assert.equal(toCents(4.35), 435);
assert.equal(toCents(0.000001), 0);
assert.equal(toCents('-0.001'), 0);
assert.equal(toCents('1e3'), 100000);
assert.equal(toCents('90071992547409.91'), 9007199254740991);
assert.throws(() => toCents('90071992547409.92'));
assert.throws(() => toCents(1e20));

console.log('PASS: Exact decimal parsing');


// Test 28: Custom allocation overflow.

const overflowCheck = validateCustomAllocation(
  100,
  [Number.MAX_SAFE_INTEGER, 1]
);

assert.equal(overflowCheck.isBalanced, false);
assert.equal(overflowCheck.differenceCents, 100);

console.log('PASS: Custom allocation overflow detection');


// Test 29: Reconcile custom shares with participants.

const reconciled = reconcileCustomShares(
  { A: 500, B: 300, C: 200 },
  ['A', 'C', 'D']
);

assert.deepEqual(
  { ...reconciled },
  { A: 500, C: 200, D: 0 }
);

assert.deepEqual(
  { ...reconcileCustomShares(undefined, ['A']) },
  { A: 0 }
);

console.log('PASS: Custom share reconciliation');


// Test 30: Adding a participant.

const morePeople = [
  ...taxPeople,
  { name: 'D' }
];

// Equal tax now splits four ways; D only pays tax.
const addedEqual = calculateBill(taxItems, morePeople);

assert.equal(addedEqual.totals.A, 6250);
assert.equal(addedEqual.totals.B, 3250);
assert.equal(addedEqual.totals.C, 1250);
assert.equal(addedEqual.totals.D, 250);
assert.equal(addedEqual.isBalanced, true);

// Proportional tax: D bought nothing, so pays no tax.
const addedProportional = calculateBill(
  proportionalTaxItems,
  morePeople
);

assert.equal(addedProportional.totals.D, 0);
assert.equal(addedProportional.totals.A, 6600);
assert.equal(addedProportional.isBalanced, true);

// Custom tax without a share for D is flagged.
const addedCustom = calculateBill(
  customTaxItems,
  morePeople
);

assert.equal(addedCustom.isBalanced, false);
assert.equal(addedCustom.allocationErrors.length, 1);

// After reconciling, D gets 0 and the bill balances.
const reconciledItems = customTaxItems.map(item => ({
  ...item,
  customTaxShares: reconcileCustomShares(
    item.customTaxShares,
    morePeople.map(person => person.name)
  )
}));

const addedReconciled = calculateBill(
  reconciledItems,
  morePeople
);

assert.equal(addedReconciled.totals.D, 0);
assert.equal(addedReconciled.isBalanced, true);

console.log('PASS: Adding participants');


console.log('\n========================================');
console.log('All Splitfinity calculation tests passed!');
console.log('Perfectly balanced.');
console.log('========================================');
