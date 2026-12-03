
const assert = require('node:assert/strict');

const {
  toCents,
  fromCents,
  formatMoney,
  splitEqually,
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

console.log('\n========================================');
console.log('All Splitfinity calculation tests passed!');
console.log('Perfectly balanced.');
console.log('========================================');
