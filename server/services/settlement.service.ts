import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { DEFAULT_CURRENCY } from "@/lib/constants/currencies"
import { RecordSettlementDTO } from "@/server/dtos/settlement.dto"
import { SettlementDAO, SettlementWithDetails } from "@/server/daos/settlement.dao"
import { GroupDAO } from "@/server/daos/group.dao"
import { ProfileDAO } from "@/server/daos/profile.dao"

export class SettlementService {
  /**
   * Validates group membership or direct participation and persists a settlement record.
   */
  static async recordSettlement(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: RecordSettlementDTO,
  ): Promise<{ settlementId: string }> {
    const groupId = dto.groupId ?? null

    if (dto.payerId === dto.payeeId) {
      throw new Error("Payer and payee cannot be the same person.")
    }

    if (groupId) {
      const group = await GroupDAO.getGroupById(supabase, groupId)
      if (!group) {
        throw new Error("Group not found or access denied.")
      }

      const memberIdSet = new Set(group.members.map(m => m.user_id))
      if (!memberIdSet.has(requestingUserId)) {
        throw new Error("You must be a member of this group to record a settlement.")
      }
      if (!memberIdSet.has(dto.payerId) || !memberIdSet.has(dto.payeeId)) {
        throw new Error("Both payer and payee must belong to this group.")
      }
    } else {
      if (requestingUserId !== dto.payerId && requestingUserId !== dto.payeeId) {
        throw new Error("You must be either the payer or payee to record a direct settlement.")
      }

      const counterpartyId = requestingUserId === dto.payerId ? dto.payeeId : dto.payerId
      const counterpartyProfile = await ProfileDAO.getById(supabase, counterpartyId)
      if (!counterpartyProfile) {
        throw new Error("Recipient account was not found.")
      }
    }

    const row = await SettlementDAO.createSettlement(supabase, {
      groupId,
      payerId: dto.payerId,
      payeeId: dto.payeeId,
      amountCents: dto.amountCents,
      currency: dto.currency || DEFAULT_CURRENCY,
      settledAt: dto.settledAt,
      notes: dto.notes?.trim() ? dto.notes.trim() : null,
      createdBy: requestingUserId,
    })

    return { settlementId: row.id }
  }

  static async listGroupSettlements(
    supabase: SupabaseClient<Database>,
    groupId: string,
    requestingUserId: string,
  ): Promise<SettlementWithDetails[]> {
    const membership = await GroupDAO.getMembership(supabase, groupId, requestingUserId)
    if (!membership) {
      return []
    }
    return SettlementDAO.getSettlementsForGroup(supabase, groupId)
  }

  static async listRecentSettlements(supabase: SupabaseClient<Database>, limit = 20): Promise<SettlementWithDetails[]> {
    return SettlementDAO.getRecentSettlementsForUser(supabase, limit)
  }
}
