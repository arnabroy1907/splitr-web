/**
 * Pure Cent-Accurate Balance Aggregation & Debt Simplification Engine
 *
 * All financial calculations run strictly in integer cents to guarantee
 * zero floating-point drift and exact zero-sum ledger conservation.
 */

export interface ExpenseLedgerSplit {
  userId: string
  amountOwedCents: number
}

export interface ExpenseLedgerEntry {
  paidBy: string
  splits: ExpenseLedgerSplit[]
}

export interface SettlementLedgerEntry {
  payerId: string
  payeeId: string
  amountCents: number
}

export interface SimplifiedDebt {
  fromUserId: string
  toUserId: string
  amountCents: number
}

export interface GroupBalanceComputation {
  netBalances: Map<string, number>
  simplifiedDebts: SimplifiedDebt[]
}

/**
 * Aggregates per-user net balances from a list of expenses and settlements.
 *
 * Convention:
 * - Positive net balance (+): the group/ledger owes this user money (creditor).
 * - Negative net balance (-): this user owes the group/ledger money (debtor).
 * - Paying an expense credits `paidBy` for all participant splits (`sum(splits)`)
 *   and debits each participant `split.userId` by `split.amountOwedCents`.
 * - Recording a settlement increases `payerId`'s net balance (debt reduced)
 *   and decreases `payeeId`'s net balance (credit reduced) by `amountCents`.
 */
export function computeNetBalances(
  expenses: ExpenseLedgerEntry[],
  settlements: SettlementLedgerEntry[],
  seedParticipantIds: string[] = [],
): Map<string, number> {
  const balances = new Map<string, number>()

  for (const uid of seedParticipantIds) {
    if (!balances.has(uid)) {
      balances.set(uid, 0)
    }
  }

  for (const exp of expenses) {
    let creditedTotal = 0
    for (const split of exp.splits) {
      if (!Number.isInteger(split.amountOwedCents) || split.amountOwedCents < 0) {
        throw new Error("Expense split amount must be a non-negative integer in cents.")
      }
      creditedTotal += split.amountOwedCents
      balances.set(split.userId, (balances.get(split.userId) ?? 0) - split.amountOwedCents)
    }
    balances.set(exp.paidBy, (balances.get(exp.paidBy) ?? 0) + creditedTotal)
  }

  for (const settlement of settlements) {
    if (settlement.payerId === settlement.payeeId) {
      throw new Error("Settlement payer and payee cannot be the same user.")
    }
    if (!Number.isInteger(settlement.amountCents) || settlement.amountCents <= 0) {
      throw new Error("Settlement amount must be a positive integer in cents.")
    }

    balances.set(settlement.payerId, (balances.get(settlement.payerId) ?? 0) + settlement.amountCents)
    balances.set(settlement.payeeId, (balances.get(settlement.payeeId) ?? 0) - settlement.amountCents)
  }

  return balances
}

/**
 * Greedy Cash-Flow Minimization Algorithm
 *
 * Converts a zero-sum net balance map into at most (N - 1) simplified payment paths
 * by repeatedly matching the largest remaining creditor with the largest remaining debtor.
 * Uses deterministic userId tie-breaking for stable UI rendering and snapshot testing.
 */
export function simplifyDebts(netBalances: Map<string, number> | Record<string, number>): SimplifiedDebt[] {
  const entries = netBalances instanceof Map ? Array.from(netBalances.entries()) : Object.entries(netBalances)

  const creditors: { userId: string; amount: number }[] = []
  const debtors: { userId: string; amount: number }[] = []
  let sumCheck = 0

  for (const [userId, balance] of entries) {
    if (!Number.isInteger(balance)) {
      throw new Error(`Net balance for user ${userId} must be an integer in cents.`)
    }
    sumCheck += balance
    if (balance > 0) {
      creditors.push({ userId, amount: balance })
    } else if (balance < 0) {
      debtors.push({ userId, amount: -balance })
    }
  }

  if (sumCheck !== 0) {
    throw new Error(`Ledger balances do not conserve zero-sum invariant (delta=${sumCheck}c).`)
  }

  const transfers: SimplifiedDebt[] = []

  const sortDescDeterministic = (a: { userId: string; amount: number }, b: { userId: string; amount: number }) => {
    if (b.amount !== a.amount) return b.amount - a.amount
    return a.userId.localeCompare(b.userId)
  }

  while (creditors.length > 0 && debtors.length > 0) {
    creditors.sort(sortDescDeterministic)
    debtors.sort(sortDescDeterministic)

    const maxCreditor = creditors[0]
    const maxDebtor = debtors[0]

    const settledAmount = Math.min(maxCreditor.amount, maxDebtor.amount)
    transfers.push({
      fromUserId: maxDebtor.userId,
      toUserId: maxCreditor.userId,
      amountCents: settledAmount,
    })

    maxCreditor.amount -= settledAmount
    maxDebtor.amount -= settledAmount

    if (maxCreditor.amount === 0) {
      creditors.shift()
    }
    if (maxDebtor.amount === 0) {
      debtors.shift()
    }
  }

  return transfers
}

/**
 * Convenience helper computing both per-member net balances and simplified transfer paths.
 */
export function computeGroupBalances(
  expenses: ExpenseLedgerEntry[],
  settlements: SettlementLedgerEntry[],
  memberIds: string[] = [],
): GroupBalanceComputation {
  const netBalances = computeNetBalances(expenses, settlements, memberIds)
  const simplifiedDebts = simplifyDebts(netBalances)
  return { netBalances, simplifiedDebts }
}

/**
 * Computes direct (non-group) pairwise net balances relative to `currentUserId`.
 * Positive result for user X = X owes `currentUserId`.
 * Negative result for user X = `currentUserId` owes X.
 */
export function computeDirectPairwiseBalances(
  currentUserId: string,
  directExpenses: ExpenseLedgerEntry[],
  directSettlements: SettlementLedgerEntry[],
): Map<string, number> {
  const counterpartyBalances = new Map<string, number>()

  for (const exp of directExpenses) {
    if (exp.paidBy === currentUserId) {
      for (const split of exp.splits) {
        if (split.userId !== currentUserId && split.amountOwedCents > 0) {
          counterpartyBalances.set(split.userId, (counterpartyBalances.get(split.userId) ?? 0) + split.amountOwedCents)
        }
      }
    } else {
      const mySplit = exp.splits.find(s => s.userId === currentUserId)
      if (mySplit && mySplit.amountOwedCents > 0) {
        counterpartyBalances.set(exp.paidBy, (counterpartyBalances.get(exp.paidBy) ?? 0) - mySplit.amountOwedCents)
      }
    }
  }

  for (const settlement of directSettlements) {
    if (settlement.payerId === settlement.payeeId || settlement.amountCents <= 0) {
      continue
    }

    if (settlement.payerId === currentUserId) {
      // You paid counterparty -> your credit toward them increases / debt decreases
      counterpartyBalances.set(
        settlement.payeeId,
        (counterpartyBalances.get(settlement.payeeId) ?? 0) + settlement.amountCents,
      )
    } else if (settlement.payeeId === currentUserId) {
      // Counterparty paid you -> what they owe you decreases
      counterpartyBalances.set(
        settlement.payerId,
        (counterpartyBalances.get(settlement.payerId) ?? 0) - settlement.amountCents,
      )
    }
  }

  return counterpartyBalances
}
