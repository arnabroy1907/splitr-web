"use client"

import React, { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { UserMinus, AlertCircle, MapPin, HandCoins, PlusCircle, ChevronDown, ChevronUp } from "lucide-react"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { Card, CardContent } from "@/components/ui/card/card"
import { AddExpenseDialog } from "@/components/expenses/add-expense-dialog"
import { SettleUpDialog } from "@/components/settlements/settle-up-dialog"
import { removeFriendAction } from "@/actions/friend.actions"
import { formatCurrencyCents } from "@/lib/constants/currencies"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import type { FriendBalanceSummary } from "@/server/services/friend.service"
import styles from "./friends.module.css"

interface FriendListProps {
  currentUser: ProfileSummary
  friends: FriendBalanceSummary[]
}

export function FriendList({ currentUser, friends }: FriendListProps) {
  const router = useRouter()
  const [removingId, setRemovingId] = useState<string | null>(null)
  const [expandedFriendIds, setExpandedFriendIds] = useState<Record<string, boolean>>({})
  const [isPending, startTransition] = useTransition()
  const [awaitingRefresh, setAwaitingRefresh] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const toggleCurrencyBreakdown = (friendId: string) => {
    setExpandedFriendIds(prev => ({ ...prev, [friendId]: !prev[friendId] }))
  }

  useEffect(() => {
    if (!awaitingRefresh || isPending) return
    const frameId = requestAnimationFrame(() => {
      setAwaitingRefresh(false)
      setRemovingId(null)
    })
    return () => cancelAnimationFrame(frameId)
  }, [awaitingRefresh, isPending])

  const handleRemove = async (friendshipId: string) => {
    setError(null)
    setRemovingId(friendshipId)
    try {
      const res = await removeFriendAction({ friendshipId })
      if (!res.success) {
        setError(res.error || "Could not remove friend.")
        setRemovingId(null)
        return
      }
      setAwaitingRefresh(true)
      startTransition(() => {
        router.refresh()
      })
    } catch {
      setError("Failed to remove friend. Please try again.")
      setRemovingId(null)
    }
  }

  return (
    <div className={styles.listWrapper}>
      {error && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className={styles.grid}>
        {friends.map(item => {
          const { friend, friendshipId, netBalances } = item
          const isRowBusy = removingId === friendshipId
          const city = friend.metadata && typeof friend.metadata.city === "string" ? friend.metadata.city : null
          const occupation =
            friend.metadata && typeof friend.metadata.occupation === "string" ? friend.metadata.occupation : null

          const hasBalances = netBalances.length > 0
          const [primaryBalance, ...otherBalances] = netBalances
          const isExpanded = Boolean(expandedFriendIds[friend.id])
          const primaryLabel = !primaryBalance
            ? "Settled up"
            : primaryBalance.amountCents > 0
              ? `Owes you ${formatCurrencyCents(primaryBalance.amountCents, primaryBalance.currency)}`
              : `You owe ${formatCurrencyCents(Math.abs(primaryBalance.amountCents), primaryBalance.currency)}`

          return (
            <Card key={friendshipId} className={styles.friendCard}>
              <CardContent className={styles.friendCardBody}>
                <div className={styles.friendTop}>
                  <div className={styles.friendIdentity}>
                    <Avatar fallbackText={friend.full_name} src={friend.avatar_url} size="md" />
                    <div className={styles.friendMeta}>
                      <span className={styles.friendName}>{friend.full_name}</span>
                      <span className={styles.friendHandle}>@{friend.username}</span>
                    </div>
                  </div>

                  <Button
                    type="button"
                    variant="ghost"
                    size="sm"
                    onClick={() => handleRemove(friendshipId)}
                    isLoading={isRowBusy}
                    disabled={removingId !== null || isPending}
                    className={styles.removeBtn}
                    title={`Remove ${friend.full_name}`}
                  >
                    <UserMinus size={15} />
                  </Button>
                </div>

                {(city || occupation) && (
                  <div className={styles.personaMeta}>
                    {occupation && <span>{occupation}</span>}
                    {city && (
                      <span className={styles.cityTag}>
                        <MapPin size={12} />
                        <span>{city}</span>
                      </span>
                    )}
                  </div>
                )}

                <div className={styles.friendBottom}>
                  <div className={styles.balanceSummaryRow}>
                    <span className={styles.balanceLabel}>Net balance</span>
                    <div className={styles.balanceSummaryRight}>
                      <span
                        className={
                          !primaryBalance
                            ? styles.balanceSettled
                            : primaryBalance.amountCents > 0
                              ? styles.balancePositive
                              : styles.balanceNegative
                        }
                      >
                        {primaryLabel}
                      </span>

                      {otherBalances.length > 0 && (
                        <button
                          type="button"
                          onClick={() => toggleCurrencyBreakdown(friend.id)}
                          className={styles.moreCurrenciesToggle}
                        >
                          <span>
                            {isExpanded
                              ? "Hide other currencies"
                              : `+${otherBalances.length} other ${otherBalances.length === 1 ? "currency" : "currencies"}`}
                          </span>
                          {isExpanded ? <ChevronUp size={12} /> : <ChevronDown size={12} />}
                        </button>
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
                              ? `Owes you ${formatCurrencyCents(entry.amountCents, entry.currency)}`
                              : `You owe ${formatCurrencyCents(Math.abs(entry.amountCents), entry.currency)}`}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className={styles.cardActionsRow}>
                    <AddExpenseDialog
                      currentUser={currentUser}
                      lockedFriend={friend}
                      trigger={
                        <Button type="button" variant="secondary" size="sm" className={styles.cardActionBtn}>
                          <PlusCircle size={13} />
                          <span>Add Expense</span>
                        </Button>
                      }
                    />

                    {hasBalances && primaryBalance && (
                      <SettleUpDialog
                        currentUserId={currentUser.id}
                        participants={[currentUser, friend]}
                        groupId={null}
                        defaultPayerId={primaryBalance.amountCents < 0 ? currentUser.id : friend.id}
                        defaultPayeeId={primaryBalance.amountCents < 0 ? friend.id : currentUser.id}
                        defaultAmountCents={Math.abs(primaryBalance.amountCents)}
                        defaultCurrency={primaryBalance.currency}
                        trigger={
                          <Button type="button" variant="outline" size="sm" className={styles.cardActionBtn}>
                            <HandCoins size={13} />
                            <span>Settle Up</span>
                          </Button>
                        }
                      />
                    )}
                  </div>
                </div>
              </CardContent>
            </Card>
          )
        })}
      </div>
    </div>
  )
}
