import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import {
  computeGroupBalances,
  computeDirectPairwiseBalances,
  ExpenseLedgerEntry,
  SettlementLedgerEntry,
} from "@/lib/algorithms/debt-simplifier"
import {
  CurrencyAmount,
  DEFAULT_CURRENCY,
  normalizeSupportedCurrency,
  sortNonZeroCurrencyAmounts,
  SupportedCurrency,
} from "@/lib/constants/currencies"
import { ExpenseDAO, RawExpenseLedger } from "@/server/daos/expense.dao"
import { SettlementDAO, SettlementLedgerRow } from "@/server/daos/settlement.dao"
import { GroupWithMembersSummary } from "@/server/daos/group.dao"
import { ProfileSummary } from "@/server/daos/profile.dao"

export interface MemberNetBalance {
  profile: ProfileSummary
  netBalances: CurrencyAmount[]
}

export interface SimplifiedDebtDisplay {
  from: ProfileSummary
  to: ProfileSummary
  amountCents: number
  currency: SupportedCurrency
}

export interface GroupBalancesSummary {
  groupId: string
  displayCurrency: SupportedCurrency
  myNetBalances: CurrencyAmount[]
  memberBalances: MemberNetBalance[]
  simplifiedDebts: SimplifiedDebtDisplay[]
}

export interface DashboardBalanceOverview {
  displayCurrency: SupportedCurrency
  totalBalanceByCurrency: CurrencyAmount[]
  youAreOwedByCurrency: CurrencyAmount[]
  youOweByCurrency: CurrencyAmount[]
  owedByCount: number
  oweToCount: number
  groupBalancesByGroupId: Record<string, CurrencyAmount[]>
  directBalancesByUserId: Record<string, CurrencyAmount[]>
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

interface PartitionedCurrencyLedgers {
  expenses: RawExpenseLedger[]
  settlements: SettlementLedgerRow[]
}

function partitionLedgersByCurrency(
  rawExpenses: RawExpenseLedger[],
  rawSettlements: SettlementLedgerRow[],
): Map<SupportedCurrency, PartitionedCurrencyLedgers> {
  const map = new Map<SupportedCurrency, PartitionedCurrencyLedgers>()

  const getBucket = (currency: SupportedCurrency) => {
    let bucket = map.get(currency)
    if (!bucket) {
      bucket = { expenses: [], settlements: [] }
      map.set(currency, bucket)
    }
    return bucket
  }

  for (const exp of rawExpenses) {
    getBucket(normalizeSupportedCurrency(exp.currency)).expenses.push(exp)
  }
  for (const settlement of rawSettlements) {
    getBucket(normalizeSupportedCurrency(settlement.currency)).settlements.push(settlement)
  }

  return map
}

function addCurrencyDelta(
  target: Map<SupportedCurrency, number>,
  currency: SupportedCurrency,
  deltaCents: number,
): void {
  if (deltaCents === 0) return
  target.set(currency, (target.get(currency) ?? 0) + deltaCents)
}

function mapToSortedCurrencyAmounts(
  currencyMap: Map<SupportedCurrency, number> | undefined,
  preferredCurrency: SupportedCurrency,
): CurrencyAmount[] {
  if (!currencyMap || currencyMap.size === 0) return []
  return sortNonZeroCurrencyAmounts(
    Array.from(currencyMap.entries()).map(([currency, amountCents]) => ({ currency, amountCents })),
    preferredCurrency,
  )
}

export class BalanceService {
  /**
   * Computes currency-segregated net balances and simplified debts for a single group.
   */
  static async getGroupBalances(
    supabase: SupabaseClient<Database>,
    groupId: string,
    currentUserId: string,
    members: ProfileSummary[],
    preferredCurrency: SupportedCurrency = DEFAULT_CURRENCY,
  ): Promise<GroupBalancesSummary> {
    const [rawExpenses, rawSettlements] = await Promise.all([
      ExpenseDAO.getGroupExpenseLedgers(supabase, groupId),
      SettlementDAO.getGroupSettlementLedgers(supabase, groupId),
    ])

    const byCurrency = partitionLedgersByCurrency(rawExpenses, rawSettlements)
    const currencies = Array.from(byCurrency.keys())
    const displayCurrency: SupportedCurrency = currencies.length === 1 ? currencies[0] : preferredCurrency

    const memberIds = members.map(m => m.id)
    const perUserBalances = new Map<string, Map<SupportedCurrency, number>>()
    for (const uid of memberIds) {
      perUserBalances.set(uid, new Map())
    }

    const rawSimplifiedDebts: {
      fromUserId: string
      toUserId: string
      amountCents: number
      currency: SupportedCurrency
    }[] = []

    for (const [currency, bucket] of byCurrency.entries()) {
      const { netBalances, simplifiedDebts } = computeGroupBalances(
        toExpenseLedgers(bucket.expenses),
        toSettlementLedgers(bucket.settlements),
        memberIds,
      )

      for (const [uid, amount] of netBalances.entries()) {
        if (!perUserBalances.has(uid)) {
          perUserBalances.set(uid, new Map())
        }
        addCurrencyDelta(perUserBalances.get(uid)!, currency, amount)
      }

      for (const debt of simplifiedDebts) {
        rawSimplifiedDebts.push({
          fromUserId: debt.fromUserId,
          toUserId: debt.toUserId,
          amountCents: debt.amountCents,
          currency,
        })
      }
    }

    const profileMap = new Map<string, ProfileSummary>()
    for (const member of members) {
      profileMap.set(member.id, member)
    }

    // Fetch profiles for any historical participants no longer in group roster
    const missingIds = Array.from(perUserBalances.entries())
      .filter(([uid, currMap]) => !profileMap.has(uid) && Array.from(currMap.values()).some(val => val !== 0))
      .map(([uid]) => uid)

    if (missingIds.length > 0) {
      const { data: extraProfiles } = await supabase
        .from("profiles")
        .select("id, username, full_name, avatar_url, metadata")
        .in("id", missingIds)
      for (const p of extraProfiles || []) {
        profileMap.set(p.id, p)
      }
    }

    const memberBalances: MemberNetBalance[] = Array.from(perUserBalances.entries())
      .filter(([uid, currMap]) => members.some(m => m.id === uid) || Array.from(currMap.values()).some(v => v !== 0))
      .map(([uid, currMap]) => ({
        profile: profileMap.get(uid) || FALLBACK_PROFILE(uid),
        netBalances: mapToSortedCurrencyAmounts(currMap, displayCurrency),
      }))
      .sort((a, b) => {
        if (a.profile.id === currentUserId) return -1
        if (b.profile.id === currentUserId) return 1
        const aPrimary = a.netBalances[0]?.amountCents ?? 0
        const bPrimary = b.netBalances[0]?.amountCents ?? 0
        return bPrimary - aPrimary
      })

    const simplifiedDisplay: SimplifiedDebtDisplay[] = rawSimplifiedDebts
      .sort((a, b) => {
        if (a.currency === displayCurrency && b.currency !== displayCurrency) return -1
        if (b.currency === displayCurrency && a.currency !== displayCurrency) return 1
        return b.amountCents - a.amountCents
      })
      .map(d => ({
        from: profileMap.get(d.fromUserId) || FALLBACK_PROFILE(d.fromUserId),
        to: profileMap.get(d.toUserId) || FALLBACK_PROFILE(d.toUserId),
        amountCents: d.amountCents,
        currency: d.currency,
      }))

    return {
      groupId,
      displayCurrency,
      myNetBalances: mapToSortedCurrencyAmounts(perUserBalances.get(currentUserId), displayCurrency),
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
   * Synchronously computes currency-segregated balances from pre-fetched ledger rows.
   */
  static computeDashboardOverviewFromLedgers(
    currentUserId: string,
    userGroups: GroupWithMembersSummary[],
    rawExpenses: RawExpenseLedger[],
    rawSettlements: SettlementLedgerRow[],
    preferredCurrency: SupportedCurrency = DEFAULT_CURRENCY,
  ): DashboardBalanceOverview {
    const activeCurrencies = new Set<SupportedCurrency>()
    const expensesByGroup = new Map<string, RawExpenseLedger[]>()
    const directExpenses: RawExpenseLedger[] = []

    for (const exp of rawExpenses) {
      activeCurrencies.add(normalizeSupportedCurrency(exp.currency))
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
      activeCurrencies.add(normalizeSupportedCurrency(s.currency))
      if (s.group_id) {
        const list = settlementsByGroup.get(s.group_id) || []
        list.push(s)
        settlementsByGroup.set(s.group_id, list)
      } else {
        directSettlements.push(s)
      }
    }

    const displayCurrency: SupportedCurrency =
      activeCurrencies.size === 1 ? Array.from(activeCurrencies)[0] : preferredCurrency

    const groupBalancesByGroupId: Record<string, CurrencyAmount[]> = {}
    const counterpartyByUserAndCurrency = new Map<string, Map<SupportedCurrency, number>>()

    const addCounterpartyDelta = (counterpartyId: string, currency: SupportedCurrency, deltaCents: number) => {
      if (deltaCents === 0) return
      let currMap = counterpartyByUserAndCurrency.get(counterpartyId)
      if (!currMap) {
        currMap = new Map()
        counterpartyByUserAndCurrency.set(counterpartyId, currMap)
      }
      addCurrencyDelta(currMap, currency, deltaCents)
    }

    for (const group of userGroups) {
      const gExpenses = expensesByGroup.get(group.id) || []
      const gSettlements = settlementsByGroup.get(group.id) || []
      const partitioned = partitionLedgersByCurrency(gExpenses, gSettlements)
      const myGroupCurrencyMap = new Map<SupportedCurrency, number>()

      for (const [currency, bucket] of partitioned.entries()) {
        const { netBalances, simplifiedDebts } = computeGroupBalances(
          toExpenseLedgers(bucket.expenses),
          toSettlementLedgers(bucket.settlements),
          group.members.map(m => m.user_id),
        )

        addCurrencyDelta(myGroupCurrencyMap, currency, netBalances.get(currentUserId) ?? 0)

        for (const transfer of simplifiedDebts) {
          if (transfer.toUserId === currentUserId) {
            addCounterpartyDelta(transfer.fromUserId, currency, transfer.amountCents)
          } else if (transfer.fromUserId === currentUserId) {
            addCounterpartyDelta(transfer.toUserId, currency, -transfer.amountCents)
          }
        }
      }

      groupBalancesByGroupId[group.id] = mapToSortedCurrencyAmounts(myGroupCurrencyMap, displayCurrency)
    }

    const directPartitioned = partitionLedgersByCurrency(directExpenses, directSettlements)
    const directNetByUserAndCurrency = new Map<string, Map<SupportedCurrency, number>>()

    for (const [currency, bucket] of directPartitioned.entries()) {
      const directMap = computeDirectPairwiseBalances(
        currentUserId,
        toExpenseLedgers(bucket.expenses),
        toSettlementLedgers(bucket.settlements),
      )

      for (const [counterpartyId, delta] of directMap.entries()) {
        if (delta === 0) continue
        let userCurrMap = directNetByUserAndCurrency.get(counterpartyId)
        if (!userCurrMap) {
          userCurrMap = new Map()
          directNetByUserAndCurrency.set(counterpartyId, userCurrMap)
        }
        addCurrencyDelta(userCurrMap, currency, delta)
        addCounterpartyDelta(counterpartyId, currency, delta)
      }
    }

    const directBalancesByUserId: Record<string, CurrencyAmount[]> = {}
    for (const [uid, currMap] of directNetByUserAndCurrency.entries()) {
      directBalancesByUserId[uid] = mapToSortedCurrencyAmounts(currMap, displayCurrency)
    }

    const owedMap = new Map<SupportedCurrency, number>()
    const oweMap = new Map<SupportedCurrency, number>()
    const owedByUsers = new Set<string>()
    const oweToUsers = new Set<string>()

    for (const [counterpartyId, currMap] of counterpartyByUserAndCurrency.entries()) {
      for (const [currency, net] of currMap.entries()) {
        if (net > 0) {
          addCurrencyDelta(owedMap, currency, net)
          owedByUsers.add(counterpartyId)
        } else if (net < 0) {
          addCurrencyDelta(oweMap, currency, -net)
          oweToUsers.add(counterpartyId)
        }
      }
    }

    const totalMap = new Map<SupportedCurrency, number>()
    for (const currency of new Set([...owedMap.keys(), ...oweMap.keys()])) {
      addCurrencyDelta(totalMap, currency, (owedMap.get(currency) ?? 0) - (oweMap.get(currency) ?? 0))
    }

    return {
      displayCurrency,
      totalBalanceByCurrency: mapToSortedCurrencyAmounts(totalMap, displayCurrency),
      youAreOwedByCurrency: mapToSortedCurrencyAmounts(owedMap, displayCurrency),
      youOweByCurrency: mapToSortedCurrencyAmounts(oweMap, displayCurrency),
      owedByCount: owedByUsers.size,
      oweToCount: oweToUsers.size,
      groupBalancesByGroupId,
      directBalancesByUserId,
    }
  }

  /**
   * Computes aggregated balances across all user groups and direct 1-on-1 expenses.
   */
  static async getDashboardOverview(
    supabase: SupabaseClient<Database>,
    currentUserId: string,
    userGroups: GroupWithMembersSummary[],
    preferredCurrency: SupportedCurrency = DEFAULT_CURRENCY,
  ): Promise<DashboardBalanceOverview> {
    const { rawExpenses, rawSettlements } = await this.fetchDashboardLedgers(supabase)
    return this.computeDashboardOverviewFromLedgers(
      currentUserId,
      userGroups,
      rawExpenses,
      rawSettlements,
      preferredCurrency,
    )
  }

  /**
   * Computes direct (outside-group) 1-on-1 net balances per currency keyed by counterparty user ID.
   */
  static async getDirectFriendBalances(
    supabase: SupabaseClient<Database>,
    currentUserId: string,
    preferredCurrency: SupportedCurrency = DEFAULT_CURRENCY,
  ): Promise<Map<string, CurrencyAmount[]>> {
    const [rawDirectExpenses, rawSettlements] = await Promise.all([
      ExpenseDAO.getDirectAccessibleExpenseLedgers(supabase),
      SettlementDAO.getAllAccessibleSettlementLedgers(supabase),
    ])

    const directSettlements = rawSettlements.filter(s => s.group_id === null)
    const partitioned = partitionLedgersByCurrency(rawDirectExpenses, directSettlements)
    const resultByUser = new Map<string, Map<SupportedCurrency, number>>()

    for (const [currency, bucket] of partitioned.entries()) {
      const pairwise = computeDirectPairwiseBalances(
        currentUserId,
        toExpenseLedgers(bucket.expenses),
        toSettlementLedgers(bucket.settlements),
      )

      for (const [counterpartyId, delta] of pairwise.entries()) {
        if (delta === 0) continue
        let userMap = resultByUser.get(counterpartyId)
        if (!userMap) {
          userMap = new Map()
          resultByUser.set(counterpartyId, userMap)
        }
        addCurrencyDelta(userMap, currency, delta)
      }
    }

    const sortedResult = new Map<string, CurrencyAmount[]>()
    for (const [uid, currMap] of resultByUser.entries()) {
      sortedResult.set(uid, mapToSortedCurrencyAmounts(currMap, preferredCurrency))
    }
    return sortedResult
  }
}
