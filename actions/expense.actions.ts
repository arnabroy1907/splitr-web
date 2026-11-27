"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { ActionResponse } from "@/actions/auth.actions"
import {
  CreateExpenseDTO,
  createExpenseSchema,
  UpdateExpenseDTO,
  updateExpenseSchema,
  DeleteExpenseDTO,
  deleteExpenseSchema,
} from "@/server/dtos/expense.dto"
import { ExpenseService } from "@/server/services/expense.service"

export async function createExpenseAction(input: CreateExpenseDTO): Promise<ActionResponse<{ expenseId: string }>> {
  try {
    const parsed = createExpenseSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid expense data",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Please sign in to log an expense." }
    }

    const result = await ExpenseService.createExpense(supabase, user.id, parsed.data)

    revalidatePath("/")
    revalidatePath("/activity")
    revalidatePath("/groups")
    revalidatePath("/friends")
    if (parsed.data.groupId) {
      revalidatePath(`/groups/${parsed.data.groupId}`)
    }

    return { success: true, data: result }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create expense"
    return { success: false, error: message }
  }
}

export async function updateExpenseAction(input: UpdateExpenseDTO): Promise<ActionResponse<{ expenseId: string }>> {
  try {
    const parsed = updateExpenseSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid expense data",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Please sign in to edit an expense." }
    }

    const result = await ExpenseService.updateExpense(supabase, user.id, parsed.data)

    revalidatePath("/")
    revalidatePath("/activity")
    revalidatePath("/groups")
    revalidatePath("/friends")
    if (result.groupId) {
      revalidatePath(`/groups/${result.groupId}`)
    }

    return { success: true, data: { expenseId: result.expenseId } }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update expense"
    return { success: false, error: message }
  }
}

export async function deleteExpenseAction(input: DeleteExpenseDTO): Promise<ActionResponse> {
  try {
    const parsed = deleteExpenseSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid expense request",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Authentication required." }
    }

    await ExpenseService.deleteExpense(supabase, user.id, parsed.data)

    revalidatePath("/")
    revalidatePath("/activity")
    revalidatePath("/groups")
    revalidatePath("/friends")
    if (parsed.data.groupId) {
      revalidatePath(`/groups/${parsed.data.groupId}`)
    }

    return { success: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to delete expense"
    return { success: false, error: message }
  }
}
