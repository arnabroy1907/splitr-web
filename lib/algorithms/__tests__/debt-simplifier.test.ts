import test from "node:test"
import assert from "node:assert/strict"
import {
  computeNetBalances,
  simplifyDebts,
  computeGroupBalances,
  computeDirectPairwiseBalances,
} from "../debt-simplifier"

test("simplifyDebts minimizes chained debts (Alice -> Bob -> Carol becomes Alice -> Carol)", () => {
  // Bob paid $20 for Alice -> Alice owes $20 (-2000), Bob is owed $20 (+2000)
  // Carol paid $20 for Bob -> Bob owes $20 (net 0), Carol is owed $20 (+2000)
  const { netBalances, simplifiedDebts } = computeGroupBalances(
    [
      {
        paidBy: "bob",
        splits: [{ userId: "alice", amountOwedCents: 2000 }],
      },
      {
        paidBy: "carol",
        splits: [{ userId: "bob", amountOwedCents: 2000 }],
      },
    ],
    [],
    ["alice", "bob", "carol"],
  )

  assert.equal(netBalances.get("alice"), -2000)
  assert.equal(netBalances.get("bob"), 0)
  assert.equal(netBalances.get("carol"), 2000)
  assert.deepEqual(simplifiedDebts, [{ fromUserId: "alice", toUserId: "carol", amountCents: 2000 }])
})

test("simplifyDebts cancels out circular debts completely", () => {
  const debts = simplifyDebts({
    alice: 0,
    bob: 0,
    carol: 0,
  })
  assert.deepEqual(debts, [])

  const computed = computeGroupBalances(
    [
      { paidBy: "alice", splits: [{ userId: "bob", amountOwedCents: 1500 }] },
      { paidBy: "bob", splits: [{ userId: "carol", amountOwedCents: 1500 }] },
      { paidBy: "carol", splits: [{ userId: "alice", amountOwedCents: 1500 }] },
    ],
    [],
  )
  assert.deepEqual(computed.simplifiedDebts, [])
})

test("computeGroupBalances handles odd cent splits plus partial and full settlements", () => {
  // $100.00 paid by Alice split 3 ways (3334, 3333, 3333)
  const expenses = [
    {
      paidBy: "alice",
      splits: [
        { userId: "alice", amountOwedCents: 3334 },
        { userId: "bob", amountOwedCents: 3333 },
        { userId: "carol", amountOwedCents: 3333 },
      ],
    },
  ]

  // Bob pays $20.00 partial, Carol settles full $33.33
  const settlements = [
    { payerId: "bob", payeeId: "alice", amountCents: 2000 },
    { payerId: "carol", payeeId: "alice", amountCents: 3333 },
  ]

  const { netBalances, simplifiedDebts } = computeGroupBalances(expenses, settlements, ["alice", "bob", "carol"])

  assert.equal(netBalances.get("alice"), 1333)
  assert.equal(netBalances.get("bob"), -1333)
  assert.equal(netBalances.get("carol"), 0)
  assert.deepEqual(simplifiedDebts, [{ fromUserId: "bob", toUserId: "alice", amountCents: 1333 }])
})

test("simplifyDebts handles 4-member complex balances in <= 3 transfers and conserves sum", () => {
  const { netBalances, simplifiedDebts } = computeGroupBalances(
    [
      // Alice paid $120 dinner for all 4 ($30 each) -> Alice +90, B -30, C -30, D -30
      {
        paidBy: "alice",
        splits: [
          { userId: "alice", amountOwedCents: 3000 },
          { userId: "bob", amountOwedCents: 3000 },
          { userId: "carol", amountOwedCents: 3000 },
          { userId: "dave", amountOwedCents: 3000 },
        ],
      },
      // Bob paid $80 uber for Bob and Carol ($40 each) -> Bob +40, Carol -40
      {
        paidBy: "bob",
        splits: [
          { userId: "bob", amountOwedCents: 4000 },
          { userId: "carol", amountOwedCents: 4000 },
        ],
      },
    ],
    [],
  )

  // Net: Alice +9000, Bob +1000, Carol -7000, Dave -3000
  assert.equal(netBalances.get("alice"), 9000)
  assert.equal(netBalances.get("bob"), 1000)
  assert.equal(netBalances.get("carol"), -7000)
  assert.equal(netBalances.get("dave"), -3000)

  // Greedy: Carol (7000) -> Alice (9000) = 7000; Dave (3000) -> Alice (2000) = 2000; Dave (1000) -> Bob (1000) = 1000
  assert.ok(simplifiedDebts.length <= 3)
  assert.deepEqual(simplifiedDebts, [
    { fromUserId: "carol", toUserId: "alice", amountCents: 7000 },
    { fromUserId: "dave", toUserId: "alice", amountCents: 2000 },
    { fromUserId: "dave", toUserId: "bob", amountCents: 1000 },
  ])
})

test("simplifyDebts rejects non-zero-sum balances and floating-point values", () => {
  assert.throws(() => simplifyDebts({ alice: 500, bob: -400 }), /zero-sum/)
  assert.throws(() => simplifyDebts({ alice: 10.5, bob: -10.5 }), /integer in cents/)
})

test("computeNetBalances preserves seeded zero-balance members", () => {
  const balances = computeNetBalances([], [], ["u1", "u2"])
  assert.equal(balances.get("u1"), 0)
  assert.equal(balances.get("u2"), 0)
})

test("computeDirectPairwiseBalances tracks symmetric 1-on-1 expenses and settlements", () => {
  const expenses = [
    {
      paidBy: "john",
      splits: [
        { userId: "john", amountOwedCents: 800 },
        { userId: "alex", amountOwedCents: 800 },
      ],
    },
    {
      paidBy: "alex",
      splits: [
        { userId: "john", amountOwedCents: 300 },
        { userId: "alex", amountOwedCents: 300 },
      ],
    },
  ]
  const settlements = [{ payerId: "alex", payeeId: "john", amountCents: 200 }]

  const johnView = computeDirectPairwiseBalances("john", expenses, settlements)
  const alexView = computeDirectPairwiseBalances("alex", expenses, settlements)

  // Net: Alex owed John $8, John owed Alex $3 -> Alex owes John $5; Alex settled $2 -> $3 remaining
  assert.equal(johnView.get("alex"), 300)
  assert.equal(alexView.get("john"), -300)
})
