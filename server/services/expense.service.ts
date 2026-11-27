import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import {
  calculateEqualSplit,
  calculateExactSplit,
  calculatePercentageSplit,
  CalculatedSplit,
} from "@/lib/algorithms/split-calculator"
import { DEFAULT_CURRENCY } from "@/lib/constants/currencies"
import { CreateExpenseDTO, DeleteExpenseDTO, UpdateExpenseDTO } from "@/server/dtos/expense.dto"
import { ExpenseDAO, ExpenseWithDetails } from "@/server/daos/expense.dao"
import { GroupDAO } from "@/server/daos/group.dao"

export class ExpenseService {
  private static inFlightOfflineSyncs = new Map<string, Promise<{ expenseId: string }>>()

  /**
   * Shared validation and split computation for both creating and updating expenses.
   */
  private static async validateAndComputeSplits(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    groupId: string | null,
    dto: Pick<CreateExpenseDTO, "amountCents" | "paidBy" | "splitType" | "participants">,
    actionVerb: "log" | "edit",
  ): Promise<CalculatedSplit[]> {
    const participantIds = dto.participants.map(p => p.userId)

    if (groupId) {
      const group = await GroupDAO.getGroupById(supabase, groupId)
      if (!group) {
        throw new Error("Group not found or access denied.")
      }

      const memberIdSet = new Set(group.members.map(m => m.user_id))
      if (!memberIdSet.has(requestingUserId)) {
        throw new Error(`You must be a member of this group to ${actionVerb} an expense.`)
      }
      if (!memberIdSet.has(dto.paidBy)) {
        throw new Error("Payer must belong to this group.")
      }
      for (const pid of participantIds) {
        if (!memberIdSet.has(pid)) {
          throw new Error("All split participants must be members of this group.")
        }
      }
    } else {
      const involvedSet = new Set([dto.paidBy, ...participantIds])
      if (!involvedSet.has(requestingUserId)) {
        throw new Error("You must be either the payer or a participant in a direct expense.")
      }
      if (involvedSet.size < 2) {
        throw new Error("Select at least one other person to split a direct expense with.")
      }
    }

    if (dto.splitType === "EQUAL") {
      return calculateEqualSplit(dto.amountCents, participantIds)
    }
    if (dto.splitType === "EXACT") {
      return calculateExactSplit(
        dto.amountCents,
        dto.participants.map(p => ({
          userId: p.userId,
          amountCents: p.amountCents ?? 0,
        })),
      )
    }
    return calculatePercentageSplit(
      dto.amountCents,
      dto.participants.map(p => ({
        userId: p.userId,
        percentage: p.percentage ?? 0,
      })),
    )
  }

  /**
   * Validates permissions & participants, computes cent-accurate splits,
   * and atomically creates the expense and its child splits.
   * For offline sync retries (`offlineSyncId`), deduplicates in-flight calls and
   * recently committed matching rows to guarantee at-most-once creation.
   */
  static async createExpense(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: CreateExpenseDTO,
  ): Promise<{ expenseId: string }> {
    const syncKey = dto.offlineSyncId ? `${requestingUserId}:${dto.offlineSyncId}` : null
    if (syncKey) {
      const activePromise = this.inFlightOfflineSyncs.get(syncKey)
      if (activePromise) {
        return activePromise
      }
    }

    const executeCreate = async (): Promise<{ expenseId: string }> => {
      const groupId = dto.groupId ?? null
      const calculated = await this.validateAndComputeSplits(supabase, requestingUserId, groupId, dto, "log")
      const today = new Date().toISOString().slice(0, 10)
      const normalizedDescription = dto.description.trim()
      const normalizedCurrency = dto.currency || DEFAULT_CURRENCY
      const normalizedExpenseDate = dto.expenseDate || today
      const normalizedCategory = dto.category || "general"
      const normalizedSplits = calculated.map(s => ({
        user_id: s.userId,
        amount_owed_cents: s.amountOwedCents,
        split_value: s.splitValue,
      }))

      if (dto.offlineSyncId) {
        const existingId = await ExpenseDAO.findRecentMatchingExpense(supabase, {
          createdBy: requestingUserId,
          groupId,
          description: normalizedDescription,
          amountCents: dto.amountCents,
          currency: normalizedCurrency,
          paidBy: dto.paidBy,
          splitType: dto.splitType,
          expenseDate: normalizedExpenseDate,
          category: normalizedCategory,
          splits: normalizedSplits,
        })
        if (existingId) {
          return { expenseId: existingId }
        }
      }

      const expenseId = await ExpenseDAO.createExpenseAtomic(supabase, {
        groupId,
        description: normalizedDescription,
        amountCents: dto.amountCents,
        currency: normalizedCurrency,
        paidBy: dto.paidBy,
        splitType: dto.splitType,
        expenseDate: normalizedExpenseDate,
        category: normalizedCategory,
        splits: normalizedSplits,
      })

      return { expenseId }
    }

    if (!syncKey) {
      return executeCreate()
    }

    const promise = executeCreate().finally(() => {
      this.inFlightOfflineSyncs.delete(syncKey)
    })
    this.inFlightOfflineSyncs.set(syncKey, promise)
    return promise
  }

  /**
   * Validates creator/payer ownership & participants, recomputes splits,
   * and atomically updates the expense and replaces its child splits.
   */
  static async updateExpense(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: UpdateExpenseDTO,
  ): Promise<{ expenseId: string; groupId: string | null }> {
    const existing = await ExpenseDAO.getById(supabase, dto.expenseId)
    if (!existing) {
      throw new Error("Expense not found.")
    }

    if (existing.created_by !== requestingUserId && existing.paid_by !== requestingUserId) {
      throw new Error("Only the creator or payer can edit this expense.")
    }

    const calculated = await this.validateAndComputeSplits(supabase, requestingUserId, existing.group_id, dto, "edit")

    const expenseId = await ExpenseDAO.updateExpenseAtomic(supabase, {
      expenseId: existing.id,
      description: dto.description.trim(),
      amountCents: dto.amountCents,
      currency: dto.currency || existing.currency || DEFAULT_CURRENCY,
      paidBy: dto.paidBy,
      splitType: dto.splitType,
      expenseDate: dto.expenseDate || existing.expense_date,
      category: dto.category || existing.category || "general",
      splits: calculated.map(s => ({
        user_id: s.userId,
        amount_owed_cents: s.amountOwedCents,
        split_value: s.splitValue,
      })),
    })

    return { expenseId, groupId: existing.group_id }
  }

  static async listGroupExpenses(
    supabase: SupabaseClient<Database>,
    groupId: string,
    requestingUserId: string,
  ): Promise<ExpenseWithDetails[]> {
    const membership = await GroupDAO.getMembership(supabase, groupId, requestingUserId)
    if (!membership) {
      return []
    }
    return ExpenseDAO.getExpensesForGroup(supabase, groupId)
  }

  static async listRecentExpenses(supabase: SupabaseClient<Database>, limit = 20): Promise<ExpenseWithDetails[]> {
    return ExpenseDAO.getRecentExpensesForUser(supabase, limit)
  }

  static async deleteExpense(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: DeleteExpenseDTO,
  ): Promise<void> {
    const existing = await ExpenseDAO.getById(supabase, dto.expenseId)
    if (!existing) {
      throw new Error("Expense not found.")
    }

    if (existing.created_by !== requestingUserId && existing.paid_by !== requestingUserId) {
      throw new Error("Only the creator or payer can delete this expense.")
    }

    await ExpenseDAO.deleteExpense(supabase, dto.expenseId)
  }
}
