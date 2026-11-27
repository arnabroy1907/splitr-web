"use client"

import React from "react"
import { ArrowRight, CheckCircle2, HandCoins, ArrowDownLeft, ArrowUpRight } from "lucide-react"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { Card, CardContent } from "@/components/ui/card/card"
import { SettleUpDialog } from "@/components/settlements/settle-up-dialog"
import { CurrencyBalanceDisplay } from "@/components/shared/currency-balance-display"
import { formatCents } from "@/lib/algorithms/split-calculator"
import { getAggregateBalancePolarity } from "@/lib/constants/currencies"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import type { GroupBalancesSummary } from "@/server/services/balance.service"
import type { SettlementWithDetails } from "@/server/daos/settlement.dao"
import styles from "./group-balances-panel.module.css"

interface GroupBalancesPanelProps {
  groupId: string
  groupName: string
  currentUserId: string
  members: ProfileSummary[]
  balances: GroupBalancesSummary
  settlements: SettlementWithDetails[]
}

export function GroupBalancesPanel({
  groupId,
  groupName,
  currentUserId,
  members,
  balances,
  settlements,
}: GroupBalancesPanelProps) {
  const { displayCurrency, myNetBalances, simplifiedDebts, memberBalances } = balances
  const currentMemberIds = new Set(members.map(m => m.id))
  const myPolarity = getAggregateBalancePolarity(myNetBalances)
  const hasMyBalances = myNetBalances.length > 0

  const displayName = (profile: ProfileSummary) => (profile.id === currentUserId ? "You" : profile.full_name)

  return (
    <div className={styles.panel}>
      {/* Current User Group Balance Banner */}
      <div
        className={
          myPolarity > 0
            ? styles.summaryBannerPositive
            : myPolarity < 0
              ? styles.summaryBannerNegative
              : styles.summaryBannerSettled
        }
      >
        <div className={styles.summaryLeft}>
          {myPolarity > 0 ? (
            <ArrowDownLeft size={20} className={styles.summaryIconPositive} />
          ) : myPolarity < 0 ? (
            <ArrowUpRight size={20} className={styles.summaryIconNegative} />
          ) : (
            <CheckCircle2 size={20} className={styles.summaryIconPositive} />
          )}
          <div>
            <div className={styles.summaryTitle}>
              {!hasMyBalances
                ? "You are settled up"
                : myPolarity > 0
                  ? "You are owed overall"
                  : myPolarity < 0
                    ? "You owe overall"
                    : "Multi-currency group balance"}
            </div>
            <div className={styles.summarySub}>
              {!hasMyBalances
                ? `No outstanding balance for you in ${groupName}`
                : myPolarity > 0
                  ? `Your net position across all expenses in ${groupName}`
                  : `Record a payment below to settle your share in ${groupName}`}
            </div>
          </div>
        </div>

        <CurrencyBalanceDisplay
          balances={myNetBalances}
          fallbackCurrency={displayCurrency}
          variant="banner"
          tone={myPolarity === 0 ? "signed" : myPolarity > 0 ? "owed" : "owe"}
          align="right"
          maxVisiblePills={3}
        />
      </div>

      {/* Simplified Debt Payments */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Suggested Settlements</h3>
          <p className={styles.sectionSubtitle}>
            Minimal transfers calculated by Splitr&apos;s debt simplification engine
          </p>
        </div>

        {simplifiedDebts.length === 0 ? (
          <Card className={styles.settledCard}>
            <CardContent className={styles.settledContent}>
              <CheckCircle2 size={26} className={styles.settledIcon} />
              <div className={styles.settledTitle}>All settled up!</div>
              <p className={styles.settledDesc}>
                Everyone in {groupName} is completely balanced with zero pending payments.
              </p>
            </CardContent>
          </Card>
        ) : (
          <div className={styles.debtList}>
            {simplifiedDebts.map(debt => (
              <div key={`${debt.from.id}->${debt.to.id}`} className={styles.debtCard}>
                <div className={styles.debtParties}>
                  <div className={styles.partyChip}>
                    <Avatar fallbackText={debt.from.full_name} src={debt.from.avatar_url} size="sm" />
                    <span className={styles.partyName}>{displayName(debt.from)}</span>
                  </div>

                  <span className={styles.owesBadge}>
                    <span>owes</span>
                    <ArrowRight size={12} />
                  </span>

                  <div className={styles.partyChip}>
                    <Avatar fallbackText={debt.to.full_name} src={debt.to.avatar_url} size="sm" />
                    <span className={styles.partyName}>{displayName(debt.to)}</span>
                  </div>
                </div>

                <div className={styles.debtRight}>
                  <span className={styles.debtAmount}>{formatCents(debt.amountCents, debt.currency)}</span>
                  {currentMemberIds.has(debt.from.id) && currentMemberIds.has(debt.to.id) && (
                    <SettleUpDialog
                      currentUserId={currentUserId}
                      participants={members}
                      groupId={groupId}
                      groupName={groupName}
                      defaultPayerId={debt.from.id}
                      defaultPayeeId={debt.to.id}
                      defaultAmountCents={debt.amountCents}
                      defaultCurrency={debt.currency}
                      trigger={
                        <Button variant="primary" size="sm">
                          <HandCoins size={14} />
                          <span>Settle Up</span>
                        </Button>
                      }
                    />
                  )}
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Per-member Net Balances */}
      <section className={styles.section}>
        <div className={styles.sectionHeader}>
          <h3 className={styles.sectionTitle}>Member Net Positions</h3>
          <p className={styles.sectionSubtitle}>Total paid minus total split share &amp; settlements per member</p>
        </div>

        <div className={styles.memberList}>
          {memberBalances.map(item => (
            <div key={item.profile.id} className={styles.memberCard}>
              <div className={styles.memberIdentity}>
                <Avatar fallbackText={item.profile.full_name} src={item.profile.avatar_url} size="sm" />
                <div className={styles.memberText}>
                  <div className={styles.memberNameRow}>
                    <span className={styles.memberName}>{item.profile.full_name}</span>
                    {item.profile.id === currentUserId && <span className={styles.youBadge}>You</span>}
                  </div>
                  <span className={styles.memberHandle}>@{item.profile.username}</span>
                </div>
              </div>

              <CurrencyBalanceDisplay
                balances={item.netBalances}
                fallbackCurrency={displayCurrency}
                variant="member"
                tone="signed"
                align="right"
                maxVisiblePills={2}
                emptyLabel="Settled"
              />
            </div>
          ))}
        </div>
      </section>

      {/* Group Settlement History */}
      {settlements.length > 0 && (
        <section className={styles.section}>
          <div className={styles.sectionHeader}>
            <h3 className={styles.sectionTitle}>Recorded Settlements ({settlements.length})</h3>
          </div>

          <div className={styles.historyList}>
            {settlements.map(s => (
              <div key={s.id} className={styles.historyRow}>
                <div className={styles.historyMain}>
                  <div className={styles.historyIconBox}>
                    <HandCoins size={15} />
                  </div>
                  <div>
                    <div className={styles.historyText}>
                      {displayName(s.payerProfile)} paid {displayName(s.payeeProfile)}
                    </div>
                    <div className={styles.historyMeta}>
                      {s.settled_at.slice(0, 10)}
                      {s.notes ? ` • ${s.notes}` : ""}
                    </div>
                  </div>
                </div>
                <span className={styles.historyAmount}>{formatCents(s.amount_cents, s.currency)}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  )
}
