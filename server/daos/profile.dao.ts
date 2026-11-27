import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"

export type ProfileRow = Database["public"]["Tables"]["profiles"]["Row"]

export type ProfileSummary = Pick<ProfileRow, "id" | "username" | "full_name" | "avatar_url" | "metadata">

export class ProfileDAO {
  static async getById(supabase: SupabaseClient<Database>, userId: string): Promise<ProfileRow | null> {
    const { data, error } = await supabase.from("profiles").select("*").eq("id", userId).maybeSingle()

    if (error) {
      throw new Error(`ProfileDAO.getById failed: ${error.message}`)
    }
    return data
  }

  static async getByUsername(supabase: SupabaseClient<Database>, username: string): Promise<ProfileRow | null> {
    const { data, error } = await supabase
      .from("profiles")
      .select("*")
      .eq("username", username.toLowerCase())
      .maybeSingle()

    if (error) {
      throw new Error(`ProfileDAO.getByUsername failed: ${error.message}`)
    }
    return data
  }

  static async isUsernameAvailable(supabase: SupabaseClient<Database>, username: string): Promise<boolean> {
    const cleanUsername = username.toLowerCase().trim()

    // 1. Try dedicated RPC function (runs with SECURITY DEFINER in PostgreSQL)
    const { data: rpcResult, error: rpcError } = await (
      supabase.rpc as unknown as (
        fn: string,
        args: { check_username: string },
      ) => Promise<{ data: boolean | null; error: { message: string } | null }>
    )("check_username_available", { check_username: cleanUsername })

    if (!rpcError && typeof rpcResult === "boolean") {
      return rpcResult
    }

    // 2. Fallback to direct table query
    const { data, error } = await supabase.from("profiles").select("id").eq("username", cleanUsername).maybeSingle()

    if (error) {
      throw new Error(`ProfileDAO.isUsernameAvailable failed: ${error.message}`)
    }
    return data === null
  }

  /**
   * Finds a registered user by exact @username or email via SECURITY DEFINER RPC.
   */
  static async findByEmailOrUsername(
    supabase: SupabaseClient<Database>,
    identifier: string,
  ): Promise<ProfileSummary | null> {
    const { data, error } = await (
      supabase.rpc as unknown as (
        fn: string,
        args: { identifier: string },
      ) => Promise<{ data: ProfileSummary[] | null; error: { message: string } | null }>
    )("find_user_for_invite", { identifier: identifier.trim() })

    if (error) {
      throw new Error(`ProfileDAO.findByEmailOrUsername failed: ${error.message}`)
    }

    return data && data.length > 0 ? data[0] : null
  }

  /**
   * Searches users by partial name, @username, or email prefix for invite pickers.
   */
  static async searchUsers(
    supabase: SupabaseClient<Database>,
    query: string,
    maxResults = 8,
  ): Promise<ProfileSummary[]> {
    const trimmed = query.trim()
    if (trimmed.length < 2) return []

    const { data, error } = await (
      supabase.rpc as unknown as (
        fn: string,
        args: { search_query: string; max_results: number },
      ) => Promise<{ data: ProfileSummary[] | null; error: { message: string } | null }>
    )("search_users_for_invite", {
      search_query: trimmed,
      max_results: maxResults,
    })

    if (error) {
      throw new Error(`ProfileDAO.searchUsers failed: ${error.message}`)
    }

    return data || []
  }

  static async updateProfile(
    supabase: SupabaseClient<Database>,
    userId: string,
    updates: {
      fullName: string
      username: string
      metadata: Database["public"]["Tables"]["profiles"]["Row"]["metadata"]
    },
  ): Promise<ProfileRow> {
    const { data, error } = await supabase
      .from("profiles")
      .update({
        full_name: updates.fullName,
        username: updates.username,
        metadata: updates.metadata,
        updated_at: new Date().toISOString(),
      })
      .eq("id", userId)
      .select("*")
      .single()

    if (error || !data) {
      throw new Error(`ProfileDAO.updateProfile failed: ${error?.message || "No row returned"}`)
    }

    return data
  }
}
