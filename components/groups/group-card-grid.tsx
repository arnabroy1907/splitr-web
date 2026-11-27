"use client"

import React, { useState } from "react"
import Link from "next/link"
import { Users, ChevronRight, ChevronDown, ChevronUp } from "lucide-react"
import { CurrencyAmount, formatCurrencyCents } from "@/lib/constants/currencies"
import { Card, CardContent } from "@/components/ui/card/card"
import { Avatar } from "@/components/ui/avatar/avatar"
import type { GroupWithMembersSummary } from "@/server/daos/group.dao"
import styles from "@/app/(dashboard)/groups/groups.module.css"

interface GroupCardGridProps {
  groups: GroupWithMembersSummary[]
  groupBalancesByGroupId: Record<string, CurrencyAmount[]>
}

export function GroupCardGrid({ groups, groupBalancesByGroupId }: GroupCardGridProps) {
  const [expandedGroupIds, setExpandedGroupIds] = useState<Record<string, boolean>>({})

  const toggleGroupBreakdown = (groupId: string) => {
    setExpandedGroupIds(prev => ({ ...prev, [groupId]: !prev[groupId] }))
  }

  return (
    <div className={styles.grid}>
      {groups.map(group => {
        const visibleMembers = group.members.slice(0, 4)
        const overflowCount = Math.max(0, group.members.length - visibleMembers.length)
        const groupBalances = groupBalancesByGroupId[group.id] || []
        const [primaryBalance, ...otherBalances] = groupBalances
        const isExpanded = Boolean(expandedGroupIds[group.id])

        return (
          <Card key={group.id} interactive className={styles.groupCard}>
            <CardContent className={styles.groupCardBody}>
              <div className={styles.groupTop}>
                <div className={styles.groupIconWrap}>
                  <Users size={20} className={styles.groupIcon} />
                </div>
                <ChevronRight size={18} className={styles.chevron} />
              </div>

              <div className={styles.groupMeta}>
                <h2 className={styles.groupName}>
                  <Link href={`/groups/${group.id}`} className={styles.groupTitleLink}>
                    {group.name}
                  </Link>
                </h2>
                <p className={styles.groupDescription}>{group.description || "No description"}</p>
              </div>

              <div className={styles.groupBottomWrap}>
                <div className={styles.groupBottom}>
                  <div className={styles.avatarStack}>
                    {visibleMembers.map(member => (
                      <div key={member.id} className={styles.stackedAvatar}>
                        <Avatar fallbackText={member.profile.full_name} src={member.profile.avatar_url} size="sm" />
                      </div>
                    ))}
                    {overflowCount > 0 && <span className={styles.overflowBadge}>+{overflowCount}</span>}
                  </div>

                  <div className={styles.groupStats}>
                    <span className={styles.memberCount}>
                      {group.members.length} {group.members.length === 1 ? "member" : "members"}
                    </span>
                    {!primaryBalance ? (
                      <span className={styles.balanceBadge}>Settled up</span>
                    ) : (
                      <>
                        <span
                          className={primaryBalance.amountCents < 0 ? styles.balanceBadgeNegative : styles.balanceBadge}
                        >
                          {primaryBalance.amountCents > 0
                            ? `Owed ${formatCurrencyCents(primaryBalance.amountCents, primaryBalance.currency)}`
                            : `You owe ${formatCurrencyCents(Math.abs(primaryBalance.amountCents), primaryBalance.currency)}`}
                        </span>
                        {otherBalances.length > 0 && (
                          <button
                            type="button"
                            onClick={e => {
                              e.preventDefault()
                              e.stopPropagation()
                              toggleGroupBreakdown(group.id)
                            }}
                            className={styles.extraCurrencyToggle}
                          >
                            <span>
                              {isExpanded
                                ? "Hide currencies"
                                : `+${otherBalances.length} more ${otherBalances.length === 1 ? "currency" : "currencies"}`}
                            </span>
                            {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                          </button>
                        )}
                      </>
                    )}
                  </div>
                </div>

                {isExpanded && otherBalances.length > 0 && (
                  <div className={styles.currencyBreakdownList}>
                    {otherBalances.map(entry => (
                      <div key={entry.currency} className={styles.currencyBreakdownRow}>
                        <span className={styles.currencyCodeLabel}>{entry.currency}</span>
                        <span
                          className={
                            entry.amountCents > 0 ? styles.currencyAmountPositive : styles.currencyAmountNegative
                          }
                        >
                          {entry.amountCents > 0
                            ? `Owed ${formatCurrencyCents(entry.amountCents, entry.currency)}`
                            : `You owe ${formatCurrencyCents(Math.abs(entry.amountCents), entry.currency)}`}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </CardContent>
          </Card>
        )
      })}
    </div>
  )
}
