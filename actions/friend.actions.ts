"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { ActionResponse } from "@/actions/auth.actions"
import { AddFriendDTO, addFriendSchema, RemoveFriendDTO, removeFriendSchema } from "@/server/dtos/friend.dto"
import { FriendService } from "@/server/services/friend.service"

export async function addFriendAction(input: AddFriendDTO): Promise<ActionResponse<{ friendName: string }>> {
  try {
    const parsed = addFriendSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid friend input",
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

    const result = await FriendService.addFriend(supabase, user.id, parsed.data)
    revalidatePath("/friends")
    revalidatePath("/")

    return { success: true, data: result }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to add friend"
    return { success: false, error: message }
  }
}

export async function removeFriendAction(input: RemoveFriendDTO): Promise<ActionResponse> {
  try {
    const parsed = removeFriendSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid request",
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

    await FriendService.removeFriend(supabase, user.id, parsed.data)
    revalidatePath("/friends")
    revalidatePath("/")

    return { success: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to remove friend"
    return { success: false, error: message }
  }
}
