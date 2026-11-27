import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import {
  computeGroupBalances,
  computeDirectPairwiseBalances,
  ExpenseLedgerEntry,
  SettlementLedgerEntry,
} from "@/lib/algorithms/debt-simplifier"
import { ExpenseDAO, RawExpenseLedger } from "@/server/daos/expense.dao"
import { SettlementDAO, SettlementLedgerRow } from "@/server/daos/settlement.dao"
import { GroupWithMembersSummary } from "@/server/daos/group.dao"
import { ProfileSummary } from "@/server/daos/profile.dao"

export interface MemberNetBalance {
  profile: ProfileSummary
  netBalanceCents: number
}

export interface SimplifiedDebtDisplay {
  from: ProfileSummary
  to: ProfileSummary
  amountCents: number
}

export interface GroupBalancesSummary {
  groupId: string
  myNetBalanceCents: number
  memberBalances: MemberNetBalance[]
  simplifiedDebts: SimplifiedDebtDisplay[]
}

export interface DashboardBalanceOverview {
  totalBalanceCents: number
  youAreOwedCents: number
  youOweCents: number
  owedByCount: number
  oweToCount: number
  groupNetByGroupId: Record<string, number>
  directNetByUserId: Record<string, number>
}

const FALLBACK_PROFILE = (id: string): ProfileSummary => ({
  id,
  username: "former_member",
  full_name: "Former Member",
  avatar_url: null,
  metadata: {},
})

function toExpenseLedgers(rows: RawExpenseLedger[]): ExpenseLedgerEntry[] {
  return rows.map(row => ({
    paidBy: row.paid_by,
    splits: (row.expense_splits || []).map(s => ({
      userId: s.user_id,
      amountOwedCents: s.amount_owed_cents,
    })),
  }))
}

function toSettlementLedgers(rows: SettlementLedgerRow[]): SettlementLedgerEntry[] {
  return rows.map(row => ({
    payerId: row.payer_id,
    payeeId: row.payee_id,
    amountCents: row.amount_cents,
  }))
}

export class BalanceService {
  /**
   * Computes net balances and simplified debts for a single group.
   */
  static async getGroupBalances(
    supabase: SupabaseClient<Database>,
    groupId: string,
    currentUserId: string,
    members: ProfileSummary[],
  ): Promise<GroupBalancesSummary> {
    const [rawExpenses, rawSettlements] = await Promise.all([
      ExpenseDAO.getGroupExpenseLedgers(supabase, groupId),
      SettlementDAO.getGroupSettlementLedgers(supabase, groupId),
    ])

    const { netBalances, simplifiedDebts } = computeGroupBalances(
      toExpenseLedgers(rawExpenses),
      toSettlementLedgers(rawSettlements),
      members.map(m => m.id),
    )

    const profileMap = new Map<string, ProfileSummary>()
    for (const member of members) {
      profileMap.set(member.id, member)
    }

    // Fetch profiles for any historical participants no longer in group roster
    const missingIds = Array.from(netBalances.keys()).filter(
      uid => !profileMap.has(uid) && (netBalances.get(uid) ?? 0) !== 0,
    )
    if (missingIds.length > 0) {
      const { data: extraProfiles } = await supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url, metadata")
        .in("id", missingIds)
      for (const p of extraProfiles || []) {
        profileMap.set(p.id, p)
      }
    }

    const memberBalances: MemberNetBalance[] = Array.from(netBalances.entries())
      .filter(([uid, bal]) => members.some(m => m.id === uid) || bal !== 0)
      .map(([uid, bal]) => ({
        profile: profileMap.get(uid) || FALLBACK_PROFILE(uid),
        netBalanceCents: bal,
      }))
      .sort((a, b) => {
        if (a.profile.id === currentUserId) return -1
        if (b.profile.id === currentUserId) return 1
        return b.netBalanceCents - a.netBalanceCents
      })

    const simplifiedDisplay: SimplifiedDebtDisplay[] = simplifiedDebts.map(d => ({
      from: profileMap.get(d.fromUserId) || FALLBACK_PROFILE(d.fromUserId),
      to: profileMap.get(d.toUserId) || FALLBACK_PROFILE(d.toUserId),
      amountCents: d.amountCents,
    }))

    return {
      groupId,
      myNetBalanceCents: netBalances.get(currentUserId) ?? 0,
      memberBalances,
      simplifiedDebts: simplifiedDisplay,
    }
  }

  /**
   * Fetches all accessible expense & settlement ledgers in parallel for balance aggregation.
   */
  static async fetchDashboardLedgers(supabase: SupabaseClient<Database>): Promise<{
    rawExpenses: RawExpenseLedger[]
    rawSettlements: SettlementLedgerRow[]
  }> {
    const [rawExpenses, rawSettlements] = await Promise.all([
      ExpenseDAO.getAllAccessibleExpenseLedgers(supabase),
      SettlementDAO.getAllAccessibleSettlementLedgers(supabase),
    ])
    return { rawExpenses, rawSettlements }
  }

  /**
   * Synchronously computes aggregated balances from pre-fetched ledger rows.
   */
  static computeDashboardOverviewFromLedgers(
    currentUserId: string,
    userGroups: GroupWithMembersSummary[],
    rawExpenses: RawExpenseLedger[],
    rawSettlements: SettlementLedgerRow[],
  ): DashboardBalanceOverview {
    const expensesByGroup = new Map<string, RawExpenseLedger[]>()
    const directExpenses: RawExpenseLedger[] = []

    for (const exp of rawExpenses) {
      if (exp.group_id) {
        const list = expensesByGroup.get(exp.group_id) || []
        list.push(exp)
        expensesByGroup.set(exp.group_id, list)
      } else {
        directExpenses.push(exp)
      }
    }

    const settlementsByGroup = new Map<string, SettlementLedgerRow[]>()
    const directSettlements: SettlementLedgerRow[] = []

    for (const s of rawSettlements) {
      if (s.group_id) {
        const list = settlementsByGroup.get(s.group_id) || []
        list.push(s)
        settlementsByGroup.set(s.group_id, list)
      } else {
        directSettlements.push(s)
      }
    }

    const groupNetByGroupId: Record<string, number> = {}
    const counterpartyNetMap = new Map<string, number>()

    for (const group of userGroups) {
      const gExpenses = expensesByGroup.get(group.id) || []
      const gSettlements = settlementsByGroup.get(group.id) || []

      const { netBalances, simplifiedDebts } = computeGroupBalances(
        toExpenseLedgers(gExpenses),
        toSettlementLedgers(gSettlements),
        group.members.map(m => m.user_id),
      )

      groupNetByGroupId[group.id] = netBalances.get(currentUserId) ?? 0

      for (const transfer of simplifiedDebts) {
        if (transfer.toUserId === currentUserId) {
          counterpartyNetMap.set(
            transfer.fromUserId,
            (counterpartyNetMap.get(transfer.fromUserId) ?? 0) + transfer.amountCents,
          )
        } else if (transfer.fromUserId === currentUserId) {
          counterpartyNetMap.set(
            transfer.toUserId,
            (counterpartyNetMap.get(transfer.toUserId) ?? 0) - transfer.amountCents,
          )
        }
      }
    }

    const directMap = computeDirectPairwiseBalances(
      currentUserId,
      toExpenseLedgers(directExpenses),
      toSettlementLedgers(directSettlements),
    )

    const directNetByUserId: Record<string, number> = {}
    for (const [counterpartyId, delta] of directMap.entries()) {
      directNetByUserId[counterpartyId] = delta
      counterpartyNetMap.set(counterpartyId, (counterpartyNetMap.get(counterpartyId) ?? 0) + delta)
    }

    let youAreOwedCents = 0
    let youOweCents = 0
    let owedByCount = 0
    let oweToCount = 0

    for (const net of counterpartyNetMap.values()) {
      if (net > 0) {
        youAreOwedCents += net
        owedByCount += 1
      } else if (net < 0) {
        youOweCents += -net
        oweToCount += 1
      }
    }

    return {
      totalBalanceCents: youAreOwedCents - youOweCents,
      youAreOwedCents,
      youOweCents,
      owedByCount,
      oweToCount,
      groupNetByGroupId,
      directNetByUserId,
    }
  }

  /**
   * Computes aggregated balances across all user groups and direct 1-on-1 expenses.
   */
  static async getDashboardOverview(
    supabase: SupabaseClient<Database>,
    currentUserId: string,
    userGroups: GroupWithMembersSummary[],
  ): Promise<DashboardBalanceOverview> {
    const { rawExpenses, rawSettlements } = await this.fetchDashboardLedgers(supabase)
    return this.computeDashboardOverviewFromLedgers(currentUserId, userGroups, rawExpenses, rawSettlements)
  }

  /**
   * Computes direct (outside-group) 1-on-1 net balances keyed by counterparty user ID.
   */
  static async getDirectFriendBalances(
    supabase: SupabaseClient<Database>,
    currentUserId: string,
  ): Promise<Map<string, number>> {
    const [rawDirectExpenses, rawSettlements] = await Promise.all([
      ExpenseDAO.getDirectAccessibleExpenseLedgers(supabase),
      SettlementDAO.getAllAccessibleSettlementLedgers(supabase),
    ])

    const directSettlements = rawSettlements.filter(s => s.group_id === null)

    return computeDirectPairwiseBalances(
      currentUserId,
      toExpenseLedgers(rawDirectExpenses),
      toSettlementLedgers(directSettlements),
    )
  }
}
