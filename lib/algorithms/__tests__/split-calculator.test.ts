import test from "node:test"
import assert from "node:assert/strict"
import {
  calculateEqualSplit,
  calculateExactSplit,
  calculatePercentageSplit,
  parseDollarsToCents,
  formatCents,
} from "../split-calculator"

test("parseDollarsToCents handles valid and edge currency inputs", () => {
  assert.equal(parseDollarsToCents("10"), 1000)
  assert.equal(parseDollarsToCents("$19.99"), 1999)
  assert.equal(parseDollarsToCents("0.01"), 1)
  assert.equal(parseDollarsToCents("1,250.5"), 125050)
  assert.equal(parseDollarsToCents("-5.00"), null)
  assert.equal(parseDollarsToCents("12.345"), null)
  assert.equal(parseDollarsToCents("abc"), null)
})

test("formatCents formats positive and negative amounts cleanly", () => {
  assert.equal(formatCents(18000), "₹180.00")
  assert.equal(formatCents(-4500), "-₹45.00")
  assert.equal(formatCents(0), "₹0.00")
  assert.equal(formatCents(18000, "USD"), "$180.00")
})

test("calculateEqualSplit distributes $100.00 across 3 people with exact cent sum", () => {
  const splits = calculateEqualSplit(10000, ["u3", "u1", "u2"])
  const sum = splits.reduce((acc, s) => acc + s.amountOwedCents, 0)

  assert.equal(sum, 10000)
  // Deterministic: sorted u1 gets 3334, u2 gets 3333, u3 gets 3333
  const map = Object.fromEntries(splits.map(s => [s.userId, s.amountOwedCents]))
  assert.equal(map.u1, 3334)
  assert.equal(map.u2, 3333)
  assert.equal(map.u3, 3333)
})

test("calculateEqualSplit handles $0.01 across 3 people", () => {
  const splits = calculateEqualSplit(1, ["u1", "u2", "u3"])
  const sum = splits.reduce((acc, s) => acc + s.amountOwedCents, 0)
  assert.equal(sum, 1)
  assert.equal(splits[0].amountOwedCents, 1)
  assert.equal(splits[1].amountOwedCents, 0)
  assert.equal(splits[2].amountOwedCents, 0)
})

test("calculateExactSplit accepts exact match and rejects mismatch", () => {
  const splits = calculateExactSplit(5000, [
    { userId: "u1", amountCents: 3250 },
    { userId: "u2", amountCents: 1750 },
  ])
  assert.equal(splits[0].amountOwedCents, 3250)
  assert.equal(splits[1].amountOwedCents, 1750)

  assert.throws(
    () =>
      calculateExactSplit(5000, [
        { userId: "u1", amountCents: 3000 },
        { userId: "u2", amountCents: 1999 },
      ]),
    /remaining to allocate/,
  )
})

test("calculatePercentageSplit allocates 33.33 / 33.33 / 33.34 using largest remainder", () => {
  const splits = calculatePercentageSplit(10000, [
    { userId: "u1", percentage: 33.33 },
    { userId: "u2", percentage: 33.33 },
    { userId: "u3", percentage: 33.34 },
  ])

  const sum = splits.reduce((acc, s) => acc + s.amountOwedCents, 0)
  assert.equal(sum, 10000)
  assert.equal(splits[0].amountOwedCents, 3333)
  assert.equal(splits[1].amountOwedCents, 3333)
  assert.equal(splits[2].amountOwedCents, 3334)
})

test("calculatePercentageSplit rejects percentages not totaling 100.00%", () => {
  assert.throws(
    () =>
      calculatePercentageSplit(10000, [
        { userId: "u1", percentage: 50 },
        { userId: "u2", percentage: 49.5 },
      ]),
    /Percentages must add up to 100.00%/,
  )
})
