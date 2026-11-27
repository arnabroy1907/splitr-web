"use server"

import { z } from "zod"
import { createClient } from "@/lib/supabase/server"
import { ActionResponse } from "@/actions/auth.actions"
import { ActivityPageResult, ActivityService } from "@/server/services/activity.service"

const fetchActivitySchema = z.object({
  filter: z.enum(["ALL", "EXPENSES", "SETTLEMENTS"]).optional().default("ALL"),
  expenseOffset: z.number().int().min(0).optional().default(0),
  settlementOffset: z.number().int().min(0).optional().default(0),
  limit: z.number().int().min(1).max(50).optional().default(15),
})

export type FetchActivityInput = z.input<typeof fetchActivitySchema>

export async function fetchActivityPageAction(input: FetchActivityInput): Promise<ActionResponse<ActivityPageResult>> {
  try {
    const parsed = fetchActivitySchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid activity query",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Please sign in to view activity." }
    }

    const page = await ActivityService.getActivityPage(supabase, parsed.data)
    return { success: true, data: page }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to load activity"
    return { success: false, error: message }
  }
}
