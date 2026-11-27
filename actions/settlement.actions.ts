"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { ActionResponse } from "@/actions/auth.actions"
import { RecordSettlementDTO, recordSettlementSchema } from "@/server/dtos/settlement.dto"
import { SettlementService } from "@/server/services/settlement.service"

export async function recordSettlementAction(
  input: RecordSettlementDTO,
): Promise<ActionResponse<{ settlementId: string }>> {
  try {
    const parsed = recordSettlementSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid settlement details",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Please sign in to record a settlement." }
    }

    const result = await SettlementService.recordSettlement(supabase, user.id, parsed.data)

    revalidatePath("/")
    revalidatePath("/activity")
    revalidatePath("/groups")
    revalidatePath("/friends")
    if (parsed.data.groupId) {
      revalidatePath(`/groups/${parsed.data.groupId}`)
    }

    return { success: true, data: result }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to record settlement"
    return { success: false, error: message }
  }
}
