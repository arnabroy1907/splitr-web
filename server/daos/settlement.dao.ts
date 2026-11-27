import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { ProfileSummary } from "@/server/daos/profile.dao"

export type SettlementRow = Database["public"]["Tables"]["settlements"]["Row"]

export interface SettlementWithDetails extends SettlementRow {
  payerProfile: ProfileSummary
  payeeProfile: ProfileSummary
  groupName: string | null
}

export interface SettlementLedgerRow {
  group_id: string | null
  payer_id: string
  payee_id: string
  amount_cents: number
  currency: string
}

const FALLBACK_PROFILE = (id: string): ProfileSummary => ({
  id,
  username: "member",
  full_name: "Splitr User",
  avatar_url: null,
  metadata: {},
})

export class SettlementDAO {
  static async createSettlement(
    supabase: SupabaseClient<Database>,
    input: {
      groupId: string | null
      payerId: string
      payeeId: string
      amountCents: number
      currency: string
      settledAt?: string
      notes: string | null
      createdBy: string
    },
  ): Promise<SettlementRow> {
    const { data, error } = await supabase
      .from("settlements")
      .insert({
        group_id: input.groupId,
        payer_id: input.payerId,
        payee_id: input.payeeId,
        amount_cents: input.amountCents,
        currency: input.currency,
        ...(input.settledAt ? { settled_at: input.settledAt } : {}),
        notes: input.notes,
        created_by: input.createdBy,
      })
      .select("*")
      .single()

    if (error || !data) {
      throw new Error(`SettlementDAO.createSettlement failed: ${error?.message || "No row returned"}`)
    }

    return data
  }

  private static async hydrateSettlements(
    supabase: SupabaseClient<Database>,
    rows: SettlementRow[],
  ): Promise<SettlementWithDetails[]> {
    if (rows.length === 0) return []

    const userIds = new Set<string>()
    const groupIds = new Set<string>()

    for (const row of rows) {
      userIds.add(row.payer_id)
      userIds.add(row.payee_id)
      if (row.group_id) groupIds.add(row.group_id)
    }

    const [profilesRes, groupsRes] = await Promise.all([
      supabase.from("profiles").select("id, username, full_name, avatar_url, metadata").in("id", Array.from(userIds)),
      groupIds.size > 0
        ? supabase.from("groups").select("id, name").in("id", Array.from(groupIds))
        : Promise.resolve({ data: [] as { id: string; name: string }[], error: null }),
    ])

    if (profilesRes.error) {
      throw new Error(`SettlementDAO.hydrateSettlements profiles failed: ${profilesRes.error.message}`)
    }
    if (groupsRes.error) {
      throw new Error(`SettlementDAO.hydrateSettlements groups failed: ${groupsRes.error.message}`)
    }

    const profileMap = new Map<string, ProfileSummary>()
    for (const p of profilesRes.data || []) {
      profileMap.set(p.id, p)
    }

    const groupNameMap = new Map<string, string>()
    for (const g of groupsRes.data || []) {
      groupNameMap.set(g.id, g.name)
    }

    return rows.map(row => ({
      ...row,
      payerProfile: profileMap.get(row.payer_id) || FALLBACK_PROFILE(row.payer_id),
      payeeProfile: profileMap.get(row.payee_id) || FALLBACK_PROFILE(row.payee_id),
      groupName: row.group_id ? groupNameMap.get(row.group_id) || null : null,
    }))
  }

  static async getSettlementsForGroup(
    supabase: SupabaseClient<Database>,
    groupId: string,
  ): Promise<SettlementWithDetails[]> {
    const { data, error } = await supabase
      .from("settlements")
      .select("*")
      .eq("group_id", groupId)
      .order("settled_at", { ascending: false })

    if (error) {
      throw new Error(`SettlementDAO.getSettlementsForGroup failed: ${error.message}`)
    }

    return this.hydrateSettlements(supabase, data || [])
  }

  static async getGroupSettlementLedgers(
    supabase: SupabaseClient<Database>,
    groupId: string,
  ): Promise<SettlementLedgerRow[]> {
    const { data, error } = await supabase
      .from("settlements")
      .select("group_id, payer_id, payee_id, amount_cents, currency")
      .eq("group_id", groupId)

    if (error) {
      throw new Error(`SettlementDAO.getGroupSettlementLedgers failed: ${error.message}`)
    }

    return (data || []) as SettlementLedgerRow[]
  }

  static async getAllAccessibleSettlementLedgers(supabase: SupabaseClient<Database>): Promise<SettlementLedgerRow[]> {
    const { data, error } = await supabase
      .from("settlements")
      .select("group_id, payer_id, payee_id, amount_cents, currency")

    if (error) {
      throw new Error(`SettlementDAO.getAllAccessibleSettlementLedgers failed: ${error.message}`)
    }

    return (data || []) as SettlementLedgerRow[]
  }

  static async getRecentSettlementsForUser(
    supabase: SupabaseClient<Database>,
    limit = 20,
    offset = 0,
  ): Promise<SettlementWithDetails[]> {
    const { data, error } = await supabase
      .from("settlements")
      .select("*")
      .order("settled_at", { ascending: false })
      .range(offset, offset + limit - 1)

    if (error) {
      throw new Error(`SettlementDAO.getRecentSettlementsForUser failed: ${error.message}`)
    }

    return this.hydrateSettlements(supabase, data || [])
  }
}
