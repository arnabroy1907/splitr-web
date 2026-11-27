import test from "node:test"
import assert from "node:assert/strict"
import type { SupabaseClient } from "@supabase/supabase-js"
import type { Database } from "../../../types/database"
import {
  DEFAULT_CURRENCY,
  formatCurrencyAmounts,
  getAggregateBalancePolarity,
  normalizeSupportedCurrency,
  sortNonZeroCurrencyAmounts,
  SUPPORTED_CURRENCIES,
} from "../../constants/currencies"
import { BalanceService } from "../../../server/services/balance.service"
import { ExpenseDAO } from "../../../server/daos/expense.dao"
import { ExpenseService } from "../../../server/services/expense.service"
import type { GroupWithMembersSummary } from "../../../server/daos/group.dao"

const dummySupabase = {} as SupabaseClient<Database>

const makeGroup = (id: string, memberIds: string[]): GroupWithMembersSummary => ({
  id,
  name: `Group ${id}`,
  description: null,
  created_by: memberIds[0],
  created_at: "2026-11-27T00:00:00Z",
  updated_at: "2026-11-27T00:00:00Z",
  members: memberIds.map(uid => ({
    id: `gm-${uid}`,
    group_id: id,
    role: "member",
    user_id: uid,
    joined_at: "2026-11-27T00:00:00Z",
    profile: {
      id: uid,
      username: uid,
      full_name: uid,
      avatar_url: null,
      metadata: {},
    },
  })),
})

test("INR is the initial default and first supported currency", () => {
  assert.equal(DEFAULT_CURRENCY, "INR")
  assert.equal(SUPPORTED_CURRENCIES[0], "INR")
  assert.equal(normalizeSupportedCurrency(undefined), "INR")
  assert.equal(normalizeSupportedCurrency("invalid"), "INR")
})

test("Dashboard overview preserves INR currency without turning it into USD", () => {
  const groups = [makeGroup("g1", ["u1", "u2"])]
  const rawExpenses = [
    {
      id: "e1",
      group_id: "g1",
      paid_by: "u1",
      currency: "INR",
      expense_splits: [
        { user_id: "u1", amount_owed_cents: 1500000 },
        { user_id: "u2", amount_owed_cents: 1500000 },
      ],
    },
  ]

  const overview = BalanceService.computeDashboardOverviewFromLedgers("u1", groups, rawExpenses, [], "USD")

  assert.equal(overview.displayCurrency, "INR")
  assert.deepEqual(overview.totalBalanceByCurrency, [{ currency: "INR", amountCents: 1500000 }])
  assert.deepEqual(overview.youAreOwedByCurrency, [{ currency: "INR", amountCents: 1500000 }])
  assert.deepEqual(overview.youOweByCurrency, [])
  assert.equal(
    formatCurrencyAmounts(overview.totalBalanceByCurrency, {
      signed: true,
      fallbackCurrency: overview.displayCurrency,
    }),
    "+₹15,000.00",
  )
  assert.equal(
    formatCurrencyAmounts(overview.groupBalancesByGroupId.g1, {
      absolute: true,
      fallbackCurrency: overview.displayCurrency,
    }),
    "₹15,000.00",
  )
})

test("Dashboard overview segregates mixed USD and INR balances without mixing sums", () => {
  const groups = [makeGroup("g1", ["u1", "u2"])]
  const rawExpenses = [
    {
      id: "e-inr",
      group_id: "g1",
      paid_by: "u1",
      currency: "INR",
      expense_splits: [
        { user_id: "u1", amount_owed_cents: 1500000 },
        { user_id: "u2", amount_owed_cents: 1500000 },
      ],
    },
    {
      id: "e-usd",
      group_id: null,
      paid_by: "u3",
      currency: "USD",
      expense_splits: [
        { user_id: "u1", amount_owed_cents: 2500 },
        { user_id: "u3", amount_owed_cents: 2500 },
      ],
    },
  ]

  const overview = BalanceService.computeDashboardOverviewFromLedgers("u1", groups, rawExpenses, [], "INR")

  assert.deepEqual(overview.youAreOwedByCurrency, [{ currency: "INR", amountCents: 1500000 }])
  assert.deepEqual(overview.youOweByCurrency, [{ currency: "USD", amountCents: 2500 }])
  assert.deepEqual(sortNonZeroCurrencyAmounts(overview.totalBalanceByCurrency, "INR"), [
    { currency: "INR", amountCents: 1500000 },
    { currency: "USD", amountCents: -2500 },
  ])
  assert.equal(getAggregateBalancePolarity(overview.totalBalanceByCurrency), 0)
  assert.equal(
    formatCurrencyAmounts(overview.totalBalanceByCurrency, {
      signed: true,
      fallbackCurrency: overview.displayCurrency,
    }),
    "+₹15,000.00 · -$25.00",
  )
})

test("ExpenseService.createExpense deduplicates offline retries while preserving online multi-create", async () => {
  const originalFind = ExpenseDAO.findRecentMatchingExpense
  const originalCreate = ExpenseDAO.createExpenseAtomic

  let createCalls = 0
  let existingId: string | null = null

  ExpenseDAO.findRecentMatchingExpense = async () => existingId
  ExpenseDAO.createExpenseAtomic = async () => {
    createCalls += 1
    // Yield a tick to test concurrent in-flight coalescing as well
    await new Promise(resolve => setTimeout(resolve, 15))
    const newId = `exp-${createCalls}`
    existingId = newId
    return newId
  }

  try {
    const baseDto = {
      groupId: null,
      description: "Airport Taxi",
      amountCents: 3000000,
      currency: "INR" as const,
      paidBy: "11111111-1111-4111-8111-111111111111",
      splitType: "EQUAL" as const,
      expenseDate: "2026-11-27",
      category: "transport" as const,
      participants: [
        { userId: "11111111-1111-4111-8111-111111111111" },
        { userId: "22222222-2222-4222-8222-222222222222" },
      ],
    }

    // Two concurrent offline sync requests with the same offlineSyncId coalesce into 1 DB insert
    const [first, second] = await Promise.all([
      ExpenseService.createExpense(dummySupabase, "11111111-1111-4111-8111-111111111111", {
        ...baseDto,
        offlineSyncId: "offline-uuid-1",
      }),
      ExpenseService.createExpense(dummySupabase, "11111111-1111-4111-8111-111111111111", {
        ...baseDto,
        offlineSyncId: "offline-uuid-1",
      }),
    ])
    assert.equal(createCalls, 1)
    assert.equal(first.expenseId, "exp-1")
    assert.equal(second.expenseId, "exp-1")

    // A later retry after dropped HTTP response finds the existing recent match and returns it idempotently
    const retry = await ExpenseService.createExpense(dummySupabase, "11111111-1111-4111-8111-111111111111", {
      ...baseDto,
      offlineSyncId: "offline-uuid-1",
    })
    assert.equal(createCalls, 1)
    assert.equal(retry.expenseId, "exp-1")

    // Regular online submit without offlineSyncId always inserts
    const online = await ExpenseService.createExpense(dummySupabase, "11111111-1111-4111-8111-111111111111", baseDto)
    assert.equal(createCalls, 2)
    assert.equal(online.expenseId, "exp-2")
  } finally {
    ExpenseDAO.findRecentMatchingExpense = originalFind
    ExpenseDAO.createExpenseAtomic = originalCreate
  }
})
