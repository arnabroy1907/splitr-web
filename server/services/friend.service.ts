import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { CurrencyAmount, DEFAULT_CURRENCY, SupportedCurrency } from "@/lib/constants/currencies"
import { AddFriendDTO, RemoveFriendDTO } from "@/server/dtos/friend.dto"
import { FriendDAO, FriendWithProfile } from "@/server/daos/friend.dao"
import { ProfileDAO } from "@/server/daos/profile.dao"
import { BalanceService } from "@/server/services/balance.service"

export interface FriendBalanceSummary extends FriendWithProfile {
  netBalances: CurrencyAmount[] // Positive = they owe you, Negative = you owe them
}

export class FriendService {
  static async listFriends(
    supabase: SupabaseClient<Database>,
    userId: string,
    preferredCurrency: SupportedCurrency = DEFAULT_CURRENCY,
  ): Promise<FriendBalanceSummary[]> {
    const [friends, directBalances] = await Promise.all([
      FriendDAO.getFriendsForUser(supabase, userId),
      BalanceService.getDirectFriendBalances(supabase, userId, preferredCurrency),
    ])

    return friends.map(item => ({
      ...item,
      netBalances: directBalances.get(item.friend.id) ?? [],
    }))
  }

  static async addFriend(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: AddFriendDTO,
  ): Promise<{ friendName: string }> {
    const targetProfile = await ProfileDAO.findByEmailOrUsername(supabase, dto.identifier)

    if (!targetProfile) {
      throw new Error(`No Splitr user found matching "${dto.identifier}". Check the email or @username.`)
    }

    if (targetProfile.id === requestingUserId) {
      throw new Error("You cannot add yourself as a friend.")
    }

    const existing = await FriendDAO.findBetweenUsers(supabase, requestingUserId, targetProfile.id)

    if (existing) {
      throw new Error(`You are already connected with ${targetProfile.full_name} (@${targetProfile.username}).`)
    }

    await FriendDAO.createFriendship(supabase, requestingUserId, targetProfile.id, "accepted")

    return { friendName: targetProfile.full_name }
  }

  static async removeFriend(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: RemoveFriendDTO,
  ): Promise<void> {
    const existing = await FriendDAO.getById(supabase, dto.friendshipId)
    if (!existing) {
      throw new Error("Friendship not found.")
    }

    if (existing.user_id_1 !== requestingUserId && existing.user_id_2 !== requestingUserId) {
      throw new Error("You do not have permission to remove this friend.")
    }

    await FriendDAO.deleteFriendship(supabase, dto.friendshipId)
  }
}
