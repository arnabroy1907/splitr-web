import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { ProfileSummary } from "@/server/daos/profile.dao"

export type FriendRow = Database["public"]["Tables"]["friends"]["Row"]

export interface FriendWithProfile {
  friendshipId: string
  status: "pending" | "accepted"
  createdAt: string
  friend: ProfileSummary
}

/**
 * Enforces PostgreSQL CHECK (user_id_1 < user_id_2) canonical ordering.
 */
function orderUserPair(userA: string, userB: string): [string, string] {
  return userA < userB ? [userA, userB] : [userB, userA]
}

export class FriendDAO {
  static async getFriendsForUser(supabase: SupabaseClient<Database>, userId: string): Promise<FriendWithProfile[]> {
    const { data: rows, error } = await supabase
      .from("friends")
      .select("*")
      .or(`user_id_1.eq.${userId},user_id_2.eq.${userId}`)
      .order("created_at", { ascending: false })

    if (error) {
      throw new Error(`FriendDAO.getFriendsForUser failed: ${error.message}`)
    }

    if (!rows || rows.length === 0) {
      return []
    }

    const partnerIds = rows.map(row => (row.user_id_1 === userId ? row.user_id_2 : row.user_id_1))

    const { data: profiles, error: profileError } = await supabase
      .from("profiles")
      .select("id, username, full_name, avatar_url, metadata")
      .in("id", partnerIds)

    if (profileError) {
      throw new Error(`FriendDAO.getFriendsForUser profiles failed: ${profileError.message}`)
    }

    const profileMap = new Map<string, ProfileSummary>()
    for (const profile of profiles || []) {
      profileMap.set(profile.id, profile)
    }

    const result: FriendWithProfile[] = []
    for (const row of rows) {
      const partnerId = row.user_id_1 === userId ? row.user_id_2 : row.user_id_1
      const friend = profileMap.get(partnerId)
      if (!friend) continue

      result.push({
        friendshipId: row.id,
        status: row.status,
        createdAt: row.created_at,
        friend,
      })
    }

    return result
  }

  static async findBetweenUsers(
    supabase: SupabaseClient<Database>,
    userA: string,
    userB: string,
  ): Promise<FriendRow | null> {
    const [user1, user2] = orderUserPair(userA, userB)
    const { data, error } = await supabase
      .from("friends")
      .select("*")
      .eq("user_id_1", user1)
      .eq("user_id_2", user2)
      .maybeSingle()

    if (error) {
      throw new Error(`FriendDAO.findBetweenUsers failed: ${error.message}`)
    }
    return data
  }

  static async getById(supabase: SupabaseClient<Database>, friendshipId: string): Promise<FriendRow | null> {
    const { data, error } = await supabase.from("friends").select("*").eq("id", friendshipId).maybeSingle()

    if (error) {
      throw new Error(`FriendDAO.getById failed: ${error.message}`)
    }
    return data
  }

  static async createFriendship(
    supabase: SupabaseClient<Database>,
    userA: string,
    userB: string,
    status: "pending" | "accepted" = "accepted",
  ): Promise<FriendRow> {
    const [user1, user2] = orderUserPair(userA, userB)
    const { data, error } = await supabase
      .from("friends")
      .insert({
        user_id_1: user1,
        user_id_2: user2,
        status,
      })
      .select("*")
      .single()

    if (error || !data) {
      throw new Error(`FriendDAO.createFriendship failed: ${error?.message || "Insert failed"}`)
    }
    return data
  }

  static async deleteFriendship(supabase: SupabaseClient<Database>, friendshipId: string): Promise<void> {
    const { error } = await supabase.from("friends").delete().eq("id", friendshipId)

    if (error) {
      throw new Error(`FriendDAO.deleteFriendship failed: ${error.message}`)
    }
  }

  static async countForUser(supabase: SupabaseClient<Database>, userId: string): Promise<number> {
    const { count, error } = await supabase
      .from("friends")
      .select("id", { count: "exact", head: true })
      .or(`user_id_1.eq.${userId},user_id_2.eq.${userId}`)

    if (error) {
      throw new Error(`FriendDAO.countForUser failed: ${error.message}`)
    }
    return count ?? 0
  }
}
