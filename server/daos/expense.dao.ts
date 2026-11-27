import { SupabaseClient } from "@supabase/supabase-js"
import { Database, Json } from "@/types/database"
import { ProfileSummary } from "@/server/daos/profile.dao"

export type ExpenseRow = Database["public"]["Tables"]["expenses"]["Row"]
export type ExpenseSplitRow = Database["public"]["Tables"]["expense_splits"]["Row"]

export interface ExpenseSplitDetail extends ExpenseSplitRow {
  profile: ProfileSummary
}

export interface ExpenseWithDetails extends ExpenseRow {
  paidByProfile: ProfileSummary
  groupName: string | null
  splits: ExpenseSplitDetail[]
}

interface RawExpenseWithSplits extends ExpenseRow {
  expense_splits?: ExpenseSplitRow[]
}

export interface RawExpenseLedger {
  id: string
  group_id: string | null
  paid_by: string
  currency: string
  expense_splits: { user_id: string; amount_owed_cents: number }[] | null
}

const FALLBACK_PROFILE = (id: string): ProfileSummary => ({
  id,
  username: "member",
  full_name: "Splitr User",
  avatar_url: null,
  metadata: {},
})

export class ExpenseDAO {
  /**
   * Atomically creates a parent expense and all child splits in one PostgreSQL transaction.
   */
  static async createExpenseAtomic(
    supabase: SupabaseClient<Database>,
    input: {
      groupId: string | null
      description: string
      amountCents: number
      currency: string
      paidBy: string
      splitType: "EQUAL" | "EXACT" | "PERCENTAGE"
      expenseDate: string
      category: string
      splits: {
        user_id: string
        amount_owed_cents: number
        split_value: number | null
      }[]
    },
  ): Promise<string> {
    const { data, error } = await supabase.rpc("create_expense_atomic", {
      p_group_id: input.groupId,
      p_description: input.description,
      p_amount_cents: input.amountCents,
      p_currency: input.currency,
      p_paid_by: input.paidBy,
      p_split_type: input.splitType,
      p_expense_date: input.expenseDate,
      p_category: input.category,
      p_splits: input.splits as unknown as Json,
    })

    if (error || !data) {
      throw new Error(`ExpenseDAO.createExpenseAtomic failed: ${error?.message || "No expense ID returned"}`)
    }

    return data
  }

  /**
   * Atomically updates an expense and replaces all child splits in one PostgreSQL transaction.
   */
  static async updateExpenseAtomic(
    supabase: SupabaseClient<Database>,
    input: {
      expenseId: string
      description: string
      amountCents: number
      currency: string
      paidBy: string
      splitType: "EQUAL" | "EXACT" | "PERCENTAGE"
      expenseDate: string
      category: string
      splits: {
        user_id: string
        amount_owed_cents: number
        split_value: number | null
      }[]
    },
  ): Promise<string> {
    const { data, error } = await supabase.rpc("update_expense_atomic", {
      p_expense_id: input.expenseId,
      p_description: input.description,
      p_amount_cents: input.amountCents,
      p_currency: input.currency,
      p_paid_by: input.paidBy,
      p_split_type: input.splitType,
      p_expense_date: input.expenseDate,
      p_category: input.category,
      p_splits: input.splits as unknown as Json,
    })

    if (error || !data) {
      throw new Error(`ExpenseDAO.updateExpenseAtomic failed: ${error?.message || "No expense ID returned"}`)
    }

    return data
  }

  /**
   * Hydrates expenses with payer profiles, split participant profiles, and optional group names.
   */
  private static async hydrateExpenses(
    supabase: SupabaseClient<Database>,
    rawExpenses: RawExpenseWithSplits[],
  ): Promise<ExpenseWithDetails[]> {
    if (rawExpenses.length === 0) return []

    const userIds = new Set<string>()
    const groupIds = new Set<string>()

    for (const exp of rawExpenses) {
      userIds.add(exp.paid_by)
      if (exp.group_id) groupIds.add(exp.group_id)
      for (const split of exp.expense_splits || []) {
        userIds.add(split.user_id)
      }
    }

    const [profilesRes, groupsRes] = await Promise.all([
      supabase.from("profiles").select("id, username, full_name, avatar_url, metadata").in("id", Array.from(userIds)),
      groupIds.size > 0
        ? supabase.from("groups").select("id, name").in("id", Array.from(groupIds))
        : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
    ])

    if (profilesRes.error) {
      throw new Error(`ExpenseDAO.hydrateExpenses profiles failed: ${profilesRes.error.message}`)
    }
    if (groupsRes.error) {
      throw new Error(`ExpenseDAO.hydrateExpenses groups failed: ${groupsRes.error.message}`)
    }

    const profileMap = new Map<string, ProfileSummary>()
    for (const p of profilesRes.data || []) {
      profileMap.set(p.id, p)
    }

    const groupNameMap = new Map<string, string>()
    for (const g of groupsRes.data || []) {
      groupNameMap.set(g.id, g.name)
    }

    return rawExpenses.map(exp => ({
      id: exp.id,
      group_id: exp.group_id,
      description: exp.description,
      amount_cents: exp.amount_cents,
      currency: exp.currency,
      paid_by: exp.paid_by,
      split_type: exp.split_type,
      expense_date: exp.expense_date,
      category: exp.category,
      created_by: exp.created_by,
      created_at: exp.created_at,
      updated_at: exp.updated_at,
      paidByProfile: profileMap.get(exp.paid_by) || FALLBACK_PROFILE(exp.paid_by),
      groupName: exp.group_id ? groupNameMap.get(exp.group_id) || null : null,
      splits: (exp.expense_splits || []).map(s => ({
        ...s,
        profile: profileMap.get(s.user_id) || FALLBACK_PROFILE(s.user_id),
      })),
    }))
  }

  static async getExpensesForGroup(supabase: SupabaseClient<Database>, groupId: string): Promise<ExpenseWithDetails[]> {
    const { data, error } = await supabase
      .from("expenses")
      .select("*, expense_splits(*)")
      .eq("group_id", groupId)
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })

    if (error) {
      throw new Error(`ExpenseDAO.getExpensesForGroup failed: ${error.message}`)
    }

    return this.hydrateExpenses(supabase, (data || []) as unknown as RawExpenseWithSplits[])
  }

  static async getRecentExpensesForUser(
    supabase: SupabaseClient<Database>,
    limit = 20,
    offset = 0,
  ): Promise<ExpenseWithDetails[]> {
    // RLS ensures only expenses the user has access to are returned
    const { data, error } = await supabase
      .from("expenses")
      .select("*, expense_splits(*)")
      .order("expense_date", { ascending: false })
      .order("created_at", { ascending: false })
      .range(offset, offset + limit - 1)

    if (error) {
      throw new Error(`ExpenseDAO.getRecentExpensesForUser failed: ${error.message}`)
    }

    return this.hydrateExpenses(supabase, (data || []) as unknown as RawExpenseWithSplits[])
  }

  static async getById(supabase: SupabaseClient<Database>, expenseId: string): Promise<ExpenseRow | null> {
    const { data, error } = await supabase.from("expenses").select("*").eq("id", expenseId).maybeSingle()

    if (error) {
      throw new Error(`ExpenseDAO.getById failed: ${error.message}`)
    }
    return data
  }

  static async deleteExpense(supabase: SupabaseClient<Database>, expenseId: string): Promise<void> {
    const { error } = await supabase.from("expenses").delete().eq("id", expenseId)
    if (error) {
      throw new Error(`ExpenseDAO.deleteExpense failed: ${error.message}`)
    }
  }

  static async getGroupExpenseLedgers(
    supabase: SupabaseClient<Database>,
    groupId: string,
  ): Promise<RawExpenseLedger[]> {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, group_id, paid_by, currency, expense_splits(user_id, amount_owed_cents)")
      .eq("group_id", groupId)

    if (error) {
      throw new Error(`ExpenseDAO.getGroupExpenseLedgers failed: ${error.message}`)
    }

    return (data || []) as unknown as RawExpenseLedger[]
  }

  static async getAllAccessibleExpenseLedgers(supabase: SupabaseClient<Database>): Promise<RawExpenseLedger[]> {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, group_id, paid_by, currency, expense_splits(user_id, amount_owed_cents)")

    if (error) {
      throw new Error(`ExpenseDAO.getAllAccessibleExpenseLedgers failed: ${error.message}`)
    }

    return (data || []) as unknown as RawExpenseLedger[]
  }

  static async getDirectAccessibleExpenseLedgers(supabase: SupabaseClient<Database>): Promise<RawExpenseLedger[]> {
    const { data, error } = await supabase
      .from("expenses")
      .select("id, group_id, paid_by, currency, expense_splits(user_id, amount_owed_cents)")
      .is("group_id", null)

    if (error) {
      throw new Error(`ExpenseDAO.getDirectAccessibleExpenseLedgers failed: ${error.message}`)
    }

    return (data || []) as unknown as RawExpenseLedger[]
  }

  /**
   * Finds a recently committed expense matching an offline sync retry payload
   * so dropped network responses during reconnect do not insert duplicate rows.
   */
  static async findRecentMatchingExpense(
    supabase: SupabaseClient<Database>,
    input: {
      createdBy: string
      groupId: string | null
      description: string
      amountCents: number
      currency: string
      paidBy: string
      splitType: Database["public"]["Tables"]["expenses"]["Row"]["split_type"]
      expenseDate: string
      category: string
      splits: { user_id: string; amount_owed_cents: number }[]
      windowMinutes?: number
    },
  ): Promise<string | null> {
    const sinceIso = new Date(Date.now() - (input.windowMinutes ?? 15) * 60 * 1000).toISOString()

    let query = supabase
      .from("expenses")
      .select("id, expense_splits(user_id, amount_owed_cents)")
      .eq("created_by", input.createdBy)
      .eq("description", input.description)
      .eq("amount_cents", input.amountCents)
      .eq("currency", input.currency)
      .eq("paid_by", input.paidBy)
      .eq("split_type", input.splitType)
      .eq("expense_date", input.expenseDate)
      .eq("category", input.category)
      .gte("created_at", sinceIso)
      .order("created_at", { ascending: false })
      .limit(5)

    query = input.groupId ? query.eq("group_id", input.groupId) : query.is("group_id", null)

    const { data, error } = await query
    if (error || !data) {
      return null
    }

    const expectedSplits = [...input.splits]
      .map(s => `${s.user_id}:${s.amount_owed_cents}`)
      .sort()
      .join("|")

    for (const candidate of data as unknown as {
      id: string
      expense_splits: { user_id: string; amount_owed_cents: number }[] | null
    }[]) {
      const candidateSplits = [...(candidate.expense_splits || [])]
        .map(s => `${s.user_id}:${s.amount_owed_cents}`)
        .sort()
        .join("|")

      if (candidateSplits === expectedSplits) {
        return candidate.id
      }
    }

    return null
  }
}
