"use server"

import { cookies } from "next/headers"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { ActionResponse } from "@/actions/auth.actions"
import {
  ChangePasswordDTO,
  changePasswordSchema,
  UpdateProfileDTO,
  updateProfileSchema,
} from "@/server/dtos/profile.dto"
import { ProfileService } from "@/server/services/profile.service"
import { TokenService } from "@/server/services/token.service"
import { ProfileDAO, ProfileRow } from "@/server/daos/profile.dao"

export async function updateProfileAction(input: UpdateProfileDTO): Promise<ActionResponse<{ profile: ProfileRow }>> {
  try {
    const parsed = updateProfileSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid profile details",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Please sign in to update your profile." }
    }

    const updatedProfile = await ProfileService.updateProfile(supabase, user.id, parsed.data)

    // Re-mint signed id_token cookie so top header & layout reflect updated name/username immediately
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (session) {
      const tokens = await TokenService.createTokensFromSession(session, user, updatedProfile)
      const cookieStore = await cookies()
      TokenService.writeTokenCookies(cookieStore, tokens)
    }

    revalidatePath("/", "layout")
    revalidatePath("/")
    revalidatePath("/profile")
    revalidatePath("/groups")
    revalidatePath("/friends")

    return { success: true, data: { profile: updatedProfile } }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update profile"
    return { success: false, error: message }
  }
}

export async function changePasswordAction(input: ChangePasswordDTO): Promise<ActionResponse> {
  try {
    const parsed = changePasswordSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid password input",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user || !user.email) {
      return { success: false, error: "Please sign in to change your password." }
    }

    await ProfileService.changePassword(supabase, user.email, parsed.data)

    // Re-mint tokens after re-authentication & password update
    const {
      data: { session },
    } = await supabase.auth.getSession()
    if (session) {
      const profile = await ProfileDAO.getById(supabase, user.id)
      const tokens = await TokenService.createTokensFromSession(session, user, profile)
      const cookieStore = await cookies()
      TokenService.writeTokenCookies(cookieStore, tokens)
    }

    return { success: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update password"
    return { success: false, error: message }
  }
}
