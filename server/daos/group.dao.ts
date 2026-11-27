import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { ProfileSummary } from "@/server/daos/profile.dao"

export type GroupRow = Database["public"]["Tables"]["groups"]["Row"]
export type GroupMemberRow = Database["public"]["Tables"]["group_members"]["Row"]

export interface GroupMemberWithProfile {
  id: string
  group_id: string
  user_id: string
  role: "admin" | "member"
  joined_at: string
  profile: ProfileSummary
}

export interface GroupWithMembersSummary extends GroupRow {
  members: GroupMemberWithProfile[]
}

interface RawMemberJoin {
  id: string
  group_id: string
  user_id: string
  role: "admin" | "member"
  joined_at: string
  profiles: ProfileSummary | ProfileSummary[] | null
}

interface RawMembershipGroupJoin {
  group_id: string
  role: "admin" | "member"
  groups: (GroupRow & { group_members?: RawMemberJoin[] }) | null
}

function normalizeMember(raw: RawMemberJoin): GroupMemberWithProfile | null {
  const profile = Array.isArray(raw.profiles) ? raw.profiles[0] : raw.profiles
  if (!profile) return null
  return {
    id: raw.id,
    group_id: raw.group_id,
    user_id: raw.user_id,
    role: raw.role,
    joined_at: raw.joined_at,
    profile,
  }
}

export class GroupDAO {
  /**
   * Lists all groups that a user belongs to, along with member rosters.
   */
  static async getGroupsForUser(
    supabase: SupabaseClient<Database>,
    userId: string,
  ): Promise<GroupWithMembersSummary[]> {
    const { data, error } = await supabase
      .from("group_members")
      .select(
        `
        group_id,
        role,
        groups (
          id,
          name,
          description,
          created_by,
          created_at,
          updated_at,
          group_members (
            id,
            group_id,
            user_id,
            role,
            joined_at,
            profiles (
              id,
              username,
              full_name,
              avatar_url,
              metadata
            )
          )
        )
      `,
      )
      .eq("user_id", userId)
      .order("joined_at", { ascending: false })

    if (error) {
      throw new Error(`GroupDAO.getGroupsForUser failed: ${error.message}`)
    }

    const rows = (data || []) as unknown as RawMembershipGroupJoin[]
    const groups: GroupWithMembersSummary[] = []

    for (const row of rows) {
      if (!row.groups) continue
      const rawMembers = row.groups.group_members || []
      const members = rawMembers.map(normalizeMember).filter((m): m is GroupMemberWithProfile => m !== null)

      groups.push({
        id: row.groups.id,
        name: row.groups.name,
        description: row.groups.description,
        created_by: row.groups.created_by,
        created_at: row.groups.created_at,
        updated_at: row.groups.updated_at,
        members,
      })
    }

    return groups
  }

  /**
   * Fetches full details and member roster for a single group.
   */
  static async getGroupById(
    supabase: SupabaseClient<Database>,
    groupId: string,
  ): Promise<GroupWithMembersSummary | null> {
    const { data, error } = await supabase
      .from("groups")
      .select(
        `
        id,
        name,
        description,
        created_by,
        created_at,
        updated_at,
        group_members (
          id,
          group_id,
          user_id,
          role,
          joined_at,
          profiles (
            id,
            username,
            full_name,
            avatar_url,
            metadata
          )
        )
      `,
      )
      .eq("id", groupId)
      .maybeSingle()

    if (error) {
      throw new Error(`GroupDAO.getGroupById failed: ${error.message}`)
    }

    if (!data) return null

    const raw = data as unknown as GroupRow & { group_members?: RawMemberJoin[] }
    const members = (raw.group_members || [])
      .map(normalizeMember)
      .filter((m): m is GroupMemberWithProfile => m !== null)
      .sort((a, b) => {
        if (a.role === b.role) return a.profile.full_name.localeCompare(b.profile.full_name)
        return a.role === "admin" ? -1 : 1
      })

    return {
      id: raw.id,
      name: raw.name,
      description: raw.description,
      created_by: raw.created_by,
      created_at: raw.created_at,
      updated_at: raw.updated_at,
      members,
    }
  }

  static async createGroup(
    supabase: SupabaseClient<Database>,
    input: { name: string; description: string | null; createdBy: string },
  ): Promise<GroupRow> {
    const { data: group, error: groupError } = await supabase
      .from("groups")
      .insert({
        name: input.name,
        description: input.description,
        created_by: input.createdBy,
      })
      .select("*")
      .single()

    if (groupError || !group) {
      throw new Error(`GroupDAO.createGroup failed: ${groupError?.message || "No group returned"}`)
    }

    return group
  }

  static async getMembership(
    supabase: SupabaseClient<Database>,
    groupId: string,
    userId: string,
  ): Promise<GroupMemberRow | null> {
    const { data, error } = await supabase
      .from("group_members")
      .select("*")
      .eq("group_id", groupId)
      .eq("user_id", userId)
      .maybeSingle()

    if (error) {
      throw new Error(`GroupDAO.getMembership failed: ${error.message}`)
    }
    return data
  }

  static async addMember(
    supabase: SupabaseClient<Database>,
    input: { groupId: string; userId: string; role: "admin" | "member" },
  ): Promise<GroupMemberRow> {
    const { data, error } = await supabase
      .from("group_members")
      .insert({
        group_id: input.groupId,
        user_id: input.userId,
        role: input.role,
      })
      .select("*")
      .single()

    if (error || !data) {
      throw new Error(`GroupDAO.addMember failed: ${error?.message || "No membership returned"}`)
    }
    return data
  }

  static async addMembersBatch(
    supabase: SupabaseClient<Database>,
    members: { group_id: string; user_id: string; role: "admin" | "member" }[],
  ): Promise<void> {
    if (members.length === 0) return

    const { error } = await supabase.from("group_members").insert(members)
    if (error) {
      throw new Error(`GroupDAO.addMembersBatch failed: ${error.message}`)
    }
  }

  static async removeMember(supabase: SupabaseClient<Database>, groupId: string, userId: string): Promise<void> {
    const { error } = await supabase.from("group_members").delete().eq("group_id", groupId).eq("user_id", userId)

    if (error) {
      throw new Error(`GroupDAO.removeMember failed: ${error.message}`)
    }
  }

  static async updateMemberRole(
    supabase: SupabaseClient<Database>,
    input: { groupId: string; userId: string; role: "admin" | "member" },
  ): Promise<GroupMemberRow> {
    const { data, error } = await supabase
      .from("group_members")
      .update({ role: input.role })
      .eq("group_id", input.groupId)
      .eq("user_id", input.userId)
      .select("*")
      .single()

    if (error || !data) {
      throw new Error(`GroupDAO.updateMemberRole failed: ${error?.message || "No row updated"}`)
    }
    return data
  }

  static async countForUser(supabase: SupabaseClient<Database>, userId: string): Promise<number> {
    const { count, error } = await supabase
      .from("group_members")
      .select("id", { count: "exact", head: true })
      .eq("user_id", userId)

    if (error) {
      throw new Error(`GroupDAO.countForUser failed: ${error.message}`)
    }
    return count ?? 0
  }
}
