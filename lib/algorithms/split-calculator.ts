/**
 * Pure Cent-Accurate Split Calculator Library
 * All financial math operates strictly in integer cents (BIGINT-safe)
 * to eliminate IEEE-754 floating-point precision drift.
 */

import { DEFAULT_CURRENCY, formatGroupedAmountFromCents, getCurrencySymbol } from "../constants/currencies"

export type SplitMode = "EQUAL" | "EXACT" | "PERCENTAGE"

export interface CalculatedSplit {
  userId: string
  amountOwedCents: number
  splitValue: number | null
}

export interface ExactSplitInput {
  userId: string
  amountCents: number
}

export interface PercentageSplitInput {
  userId: string
  percentage: number // e.g. 33.33 means 33.33%
}

/**
 * Converts a user-entered dollar string/number (e.g. "19.99") to integer cents (1999).
 * Returns null if invalid or negative.
 */
export function parseDollarsToCents(input: string | number): number | null {
  if (typeof input === "number") {
    if (!Number.isFinite(input) || input < 0) return null
    return Math.round(input * 100)
  }

  const trimmed = input.trim().replace(/[₹€£¥$,\s]/g, "")
  if (!trimmed || !/^\d+(\.\d{0,2})?$/.test(trimmed)) {
    return null
  }

  const [wholePart, fracPart = ""] = trimmed.split(".")
  const paddedFrac = (fracPart + "00").slice(0, 2)
  const cents = Number(wholePart) * 100 + Number(paddedFrac)

  return Number.isSafeInteger(cents) ? cents : null
}

/**
 * Formats integer cents into a clean currency string (e.g. 1250 -> "₹12.50" by default).
 */
export function formatCents(cents: number, currency: string = DEFAULT_CURRENCY): string {
  const absDollars = formatGroupedAmountFromCents(cents, currency)
  const symbol = getCurrencySymbol(currency)
  return cents < 0 ? `-${symbol}${absDollars}` : `${symbol}${absDollars}`
}

/**
 * 1. EQUAL SPLIT
 * Distributes integer cents evenly and assigns remainder pennies deterministically
 * (sorted by userId, or keeping input order deterministically: first `remainder` participants get +1 cent).
 */
export function calculateEqualSplit(totalCents: number, participantIds: string[]): CalculatedSplit[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new Error("Total expense amount must be greater than $0.00.")
  }

  const uniqueIds = Array.from(new Set(participantIds))
  if (uniqueIds.length === 0) {
    throw new Error("Select at least one participant to split the expense.")
  }

  const count = uniqueIds.length
  const baseShare = Math.floor(totalCents / count)
  const remainder = totalCents % count

  // Assign remainder cents deterministically in sorted userId order so result
  // does not depend on UI array ordering.
  const sortedForRemainder = [...uniqueIds].sort()
  const extraCentSet = new Set(sortedForRemainder.slice(0, remainder))

  return uniqueIds.map(userId => ({
    userId,
    amountOwedCents: baseShare + (extraCentSet.has(userId) ? 1 : 0),
    splitValue: null,
  }))
}

/**
 * 2. EXACT AMOUNTS SPLIT
 * Validates every participant has a non-negative integer share and the total matches `totalCents`.
 */
export function calculateExactSplit(totalCents: number, shares: ExactSplitInput[]): CalculatedSplit[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new Error("Total expense amount must be greater than $0.00.")
  }

  if (shares.length === 0) {
    throw new Error("Select at least one participant.")
  }

  const seen = new Set<string>()
  let sum = 0

  for (const share of shares) {
    if (seen.has(share.userId)) {
      throw new Error("Duplicate participant found in exact split.")
    }
    seen.add(share.userId)

    if (!Number.isInteger(share.amountCents) || share.amountCents < 0) {
      throw new Error("Individual split amounts cannot be negative.")
    }
    sum += share.amountCents
  }

  if (sum !== totalCents) {
    const diff = totalCents - sum
    const action = diff > 0 ? `${formatCents(diff)} remaining to allocate` : `${formatCents(Math.abs(diff))} over total`
    throw new Error(`Exact split amounts must equal ${formatCents(totalCents)} (${action}).`)
  }

  return shares.map(share => ({
    userId: share.userId,
    amountOwedCents: share.amountCents,
    splitValue: Number((share.amountCents / 100).toFixed(2)),
  }))
}

/**
 * 3. PERCENTAGE SPLIT (Largest Remainder / Hamilton Method)
 * Validates percentages sum to exactly 100.00% (10,000 basis points)
 * and distributes cents without losing or creating rounding pennies.
 */
export function calculatePercentageSplit(totalCents: number, shares: PercentageSplitInput[]): CalculatedSplit[] {
  if (!Number.isInteger(totalCents) || totalCents <= 0) {
    throw new Error("Total expense amount must be greater than $0.00.")
  }

  if (shares.length === 0) {
    throw new Error("Select at least one participant.")
  }

  const seen = new Set<string>()
  let totalBasisPoints = 0

  const normalized = shares.map(share => {
    if (seen.has(share.userId)) {
      throw new Error("Duplicate participant found in percentage split.")
    }
    seen.add(share.userId)

    if (!Number.isFinite(share.percentage) || share.percentage < 0) {
      throw new Error("Percentages cannot be negative.")
    }

    const bps = Math.round(share.percentage * 100) // 100.00% === 10000 bps
    totalBasisPoints += bps

    const exactNumerator = totalCents * bps
    const floorCents = Math.floor(exactNumerator / 10000)
    const remainderFraction = exactNumerator % 10000

    return {
      userId: share.userId,
      percentage: Number((bps / 100).toFixed(2)),
      floorCents,
      remainderFraction,
    }
  })

  if (totalBasisPoints !== 10000) {
    const diffPct = ((10000 - totalBasisPoints) / 100).toFixed(2)
    throw new Error(
      `Percentages must add up to 100.00% (currently ${(totalBasisPoints / 100).toFixed(2)}%, ${Number(diffPct) > 0 ? `${diffPct}% remaining` : `${Math.abs(Number(diffPct)).toFixed(2)}% over`}).`,
    )
  }

  const floorSum = normalized.reduce((acc, item) => acc + item.floorCents, 0)
  const penniesToDistribute = totalCents - floorSum

  // Largest remainder gets extra pennies; deterministic tie-breaker by userId
  const rankedForExtras = [...normalized].sort((a, b) => {
    if (b.remainderFraction !== a.remainderFraction) {
      return b.remainderFraction - a.remainderFraction
    }
    return a.userId.localeCompare(b.userId)
  })

  const extraPennyRecipients = new Set(rankedForExtras.slice(0, penniesToDistribute).map(item => item.userId))

  return normalized.map(item => ({
    userId: item.userId,
    amountOwedCents: item.floorCents + (extraPennyRecipients.has(item.userId) ? 1 : 0),
    splitValue: item.percentage,
  }))
}
