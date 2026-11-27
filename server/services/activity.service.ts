import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { ExpenseDAO, ExpenseWithDetails } from "@/server/daos/expense.dao"
import { SettlementDAO, SettlementWithDetails } from "@/server/daos/settlement.dao"

export type ActivityFilter = "ALL" | "EXPENSES" | "SETTLEMENTS"

export type TimelineActivityItem =
  | { kind: "expense"; sortMs: number; expense: ExpenseWithDetails }
  | { kind: "settlement"; sortMs: number; settlement: SettlementWithDetails }

export interface ActivityCursor {
  expenseOffset: number
  settlementOffset: number
}

export interface ActivityPageResult {
  items: TimelineActivityItem[]
  nextCursor: ActivityCursor
  hasMore: boolean
}

export function getExpenseSortMs(exp: Pick<ExpenseWithDetails, "expense_date" | "created_at">): number {
  const sortIso = exp.expense_date === exp.created_at.slice(0, 10) ? exp.created_at : `${exp.expense_date}T12:00:00Z`
  return new Date(sortIso).getTime()
}

export class ActivityService {
  /**
   * Fetches a chronologically merged, paginated slice of expenses and settlements.
   * Uses independent per-table offsets so interleaved items never skip or duplicate.
   */
  static async getActivityPage(
    supabase: SupabaseClient<Database>,
    options: {
      filter?: ActivityFilter
      expenseOffset?: number
      settlementOffset?: number
      limit?: number
    } = {},
  ): Promise<ActivityPageResult> {
    const filter = options.filter ?? "ALL"
    const expenseOffset = Math.max(0, options.expenseOffset ?? 0)
    const settlementOffset = Math.max(0, options.settlementOffset ?? 0)
    const limit = Math.min(50, Math.max(1, options.limit ?? 15))
    const fetchCount = limit + 1

    const [rawExpenses, rawSettlements] = await Promise.all([
      filter === "SETTLEMENTS"
        ? Promise.resolve([] as ExpenseWithDetails[])
        : ExpenseDAO.getRecentExpensesForUser(supabase, fetchCount, expenseOffset),
      filter === "EXPENSES"
        ? Promise.resolve([] as SettlementWithDetails[])
        : SettlementDAO.getRecentSettlementsForUser(supabase, fetchCount, settlementOffset),
    ])

    const merged: TimelineActivityItem[] = []
    for (const exp of rawExpenses) {
      merged.push({
        kind: "expense",
        sortMs: getExpenseSortMs(exp),
        expense: exp,
      })
    }
    for (const settlement of rawSettlements) {
      merged.push({
        kind: "settlement",
        sortMs: new Date(settlement.settled_at).getTime(),
        settlement,
      })
    }

    merged.sort((a, b) => b.sortMs - a.sortMs)

    const pageItems = merged.slice(0, limit)
    let consumedExpenses = 0
    let consumedSettlements = 0
    for (const item of pageItems) {
      if (item.kind === "expense") consumedExpenses += 1
      else consumedSettlements += 1
    }

    const hasMore = rawExpenses.length > consumedExpenses || rawSettlements.length > consumedSettlements

    return {
      items: pageItems,
      nextCursor: {
        expenseOffset: expenseOffset + consumedExpenses,
        settlementOffset: settlementOffset + consumedSettlements,
      },
      hasMore,
    }
  }
}
