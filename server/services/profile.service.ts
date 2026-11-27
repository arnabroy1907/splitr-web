import { SupabaseClient } from "@supabase/supabase-js"
import { Database, ProfileMetadata } from "@/types/database"
import { DEFAULT_CURRENCY } from "@/lib/constants/currencies"
import { ProfileDAO, ProfileRow } from "@/server/daos/profile.dao"
import { ChangePasswordDTO, UpdateProfileDTO } from "@/server/dtos/profile.dto"

export class ProfileService {
  /**
   * Validates username uniqueness and updates the user's profile and metadata.
   */
  static async updateProfile(
    supabase: SupabaseClient<Database>,
    userId: string,
    dto: UpdateProfileDTO,
  ): Promise<ProfileRow> {
    const cleanFullName = dto.fullName.trim()
    const cleanUsername = dto.username.trim().toLowerCase()

    const existing = await ProfileDAO.getById(supabase, userId)
    if (!existing) {
      throw new Error("Profile record not found.")
    }

    if (cleanUsername !== existing.username) {
      const available = await ProfileDAO.isUsernameAvailable(supabase, cleanUsername)
      if (!available) {
        throw new Error(`Username @${cleanUsername} is already taken.`)
      }
    }

    const nextMetadata: ProfileMetadata = {
      ...(existing.metadata || {}),
      preferred_currency: dto.preferredCurrency || DEFAULT_CURRENCY,
    }

    const cleanCity = (dto.city || "").trim()
    if (cleanCity) nextMetadata.city = cleanCity
    else delete nextMetadata.city

    const cleanOccupation = (dto.occupation || "").trim()
    if (cleanOccupation) nextMetadata.occupation = cleanOccupation
    else delete nextMetadata.occupation

    const cleanBio = (dto.bio || "").trim()
    if (cleanBio) nextMetadata.bio = cleanBio
    else delete nextMetadata.bio

    const updatedProfile = await ProfileDAO.updateProfile(supabase, userId, {
      fullName: cleanFullName,
      username: cleanUsername,
      metadata: nextMetadata,
    })

    // Keep Supabase Auth raw_user_meta_data in sync cleanly
    await supabase.auth.updateUser({
      data: {
        full_name: cleanFullName,
        username: cleanUsername,
        profile_metadata: nextMetadata,
      },
    })

    return updatedProfile
  }

  /**
   * Verifies the user's current password and updates to the new password.
   */
  static async changePassword(
    supabase: SupabaseClient<Database>,
    email: string,
    dto: ChangePasswordDTO,
  ): Promise<void> {
    const { error: verifyError } = await supabase.auth.signInWithPassword({
      email,
      password: dto.currentPassword,
    })

    if (verifyError) {
      throw new Error("Current password is incorrect.")
    }

    const { error: updateError } = await supabase.auth.updateUser({
      password: dto.newPassword,
    })

    if (updateError) {
      throw new Error(updateError.message || "Could not update password.")
    }
  }
}
