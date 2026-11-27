"use client"

import React, { useState } from "react"
import clsx from "clsx"
import { CurrencyAmount, DEFAULT_CURRENCY, formatCurrencyCents, SupportedCurrency } from "@/lib/constants/currencies"
import styles from "./currency-balance-display.module.css"

type DisplayVariant = "kpi" | "banner" | "cardBadge" | "member"
type BalanceTone = "signed" | "owed" | "owe"

interface CurrencyBalanceDisplayProps {
  balances: CurrencyAmount[]
  fallbackCurrency?: SupportedCurrency
  variant?: DisplayVariant
  tone?: BalanceTone
  maxVisiblePills?: number
  align?: "left" | "right"
  emptyLabel?: string
  primaryPrefix?: string
  allowExpand?: boolean
}

function formatEntryValue(entry: CurrencyAmount, tone: BalanceTone): { text: string; isPositive: boolean } {
  const absFormatted = formatCurrencyCents(Math.abs(entry.amountCents), entry.currency)
  if (tone === "owed") {
    return { text: absFormatted, isPositive: true }
  }
  if (tone === "owe") {
    return { text: absFormatted, isPositive: false }
  }
  if (entry.amountCents > 0) {
    return { text: `+${absFormatted}`, isPositive: true }
  }
  if (entry.amountCents < 0) {
    return { text: `-${absFormatted}`, isPositive: false }
  }
  return { text: absFormatted, isPositive: true }
}

export function CurrencyBalanceDisplay({
  balances,
  fallbackCurrency = DEFAULT_CURRENCY,
  variant = "kpi",
  tone = "signed",
  maxVisiblePills = 3,
  align = "left",
  emptyLabel,
  primaryPrefix,
  allowExpand = true,
}: CurrencyBalanceDisplayProps) {
  const [expanded, setExpanded] = useState(false)

  const nonZero = balances.filter(b => b.amountCents !== 0)
  if (nonZero.length === 0) {
    const settledText = emptyLabel ?? formatCurrencyCents(0, fallbackCurrency)
    if (variant === "cardBadge") {
      return <span className={styles.badgeSettled}>{settledText}</span>
    }
    const heroClass =
      variant === "kpi"
        ? styles.kpiHero
        : variant === "banner"
          ? styles.bannerHero
          : clsx(styles.memberHero, styles.settled)
    return (
      <div className={clsx(styles.wrapper, align === "right" && styles.alignRight)}>
        <span className={clsx(heroClass, variant === "banner" ? styles.positive : styles.neutral)}>{settledText}</span>
      </div>
    )
  }

  const [primary, ...secondary] = nonZero
  const primaryFormatted = formatEntryValue(primary, tone)
  const effectiveLabelPrefix =
    primaryPrefix ?? (variant === "cardBadge" ? (primary.amountCents > 0 ? "Owed " : "You owe ") : "")
  const primaryDisplayText =
    variant === "cardBadge"
      ? `${effectiveLabelPrefix}${formatCurrencyCents(Math.abs(primary.amountCents), primary.currency)}`
      : primaryFormatted.text

  const visibleSecondary = expanded ? secondary : secondary.slice(0, maxVisiblePills)
  const hiddenCount = Math.max(0, secondary.length - visibleSecondary.length)

  return (
    <div className={clsx(styles.wrapper, align === "right" && styles.alignRight)}>
      {variant === "cardBadge" ? (
        <div className={styles.cardBadgeRow}>
          <span className={primary.amountCents < 0 ? styles.badgeNegative : styles.badgePositive}>
            {primaryDisplayText}
          </span>
        </div>
      ) : (
        <div
          className={clsx(
            variant === "kpi" ? styles.kpiHero : variant === "banner" ? styles.bannerHero : styles.memberHero,
            primaryFormatted.isPositive ? styles.positive : styles.negative,
          )}
        >
          {primaryDisplayText}
        </div>
      )}

      {secondary.length > 0 && (
        <div className={styles.pillRow}>
          {visibleSecondary.map(item => {
            const formatted = formatEntryValue(item, tone)
            return (
              <span key={item.currency} className={formatted.isPositive ? styles.pillPositive : styles.pillNegative}>
                {formatted.text}
              </span>
            )
          })}

          {hiddenCount > 0 &&
            (allowExpand ? (
              <button
                type="button"
                className={clsx(styles.pillNeutral, styles.moreButton)}
                onClick={e => {
                  e.preventDefault()
                  e.stopPropagation()
                  setExpanded(true)
                }}
              >
                +{hiddenCount} more
              </button>
            ) : (
              <span className={styles.pillNeutral}>+{hiddenCount} more</span>
            ))}

          {expanded && secondary.length > maxVisiblePills && allowExpand && (
            <button
              type="button"
              className={clsx(styles.pillNeutral, styles.moreButton)}
              onClick={e => {
                e.preventDefault()
                e.stopPropagation()
                setExpanded(false)
              }}
            >
              Show less
            </button>
          )}
        </div>
      )}
    </div>
  )
}
