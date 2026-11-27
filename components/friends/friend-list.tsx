"use client"

import React, { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { UserMinus, AlertCircle, MapPin, HandCoins } from "lucide-react"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { Card, CardContent } from "@/components/ui/card/card"
import { SettleUpDialog } from "@/components/settlements/settle-up-dialog"
import { removeFriendAction } from "@/actions/friend.actions"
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
  const [isPending, startTransition] = useTransition()
  const [awaitingRefresh, setAwaitingRefresh] = useState(false)
  const [error, setError] = useState<string | null>(null)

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
          const { friend, friendshipId, netBalanceCents } = item
          const isRowBusy = removingId === friendshipId
          const city = friend.metadata && typeof friend.metadata.city === "string" ? friend.metadata.city : null
          const occupation =
            friend.metadata && typeof friend.metadata.occupation === "string" ? friend.metadata.occupation : null

          const formattedBalance = `$${(Math.abs(netBalanceCents) / 100).toFixed(2)}`
          const balanceLabel =
            netBalanceCents === 0
              ? "Settled up"
              : netBalanceCents > 0
                ? `Owes you ${formattedBalance}`
                : `You owe ${formattedBalance}`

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
                  <span className={styles.balanceLabel}>Net balance</span>
                  <div className={styles.balanceActions}>
                    <span
                      className={
                        netBalanceCents > 0
                          ? styles.balancePositive
                          : netBalanceCents < 0
                            ? styles.balanceNegative
                            : styles.balanceSettled
                      }
                    >
                      {balanceLabel}
                    </span>

                    {netBalanceCents !== 0 && (
                      <SettleUpDialog
                        currentUserId={currentUser.id}
                        participants={[currentUser, friend]}
                        groupId={null}
                        defaultPayerId={netBalanceCents < 0 ? currentUser.id : friend.id}
                        defaultPayeeId={netBalanceCents < 0 ? friend.id : currentUser.id}
                        defaultAmountCents={Math.abs(netBalanceCents)}
                        trigger={
                          <Button type="button" variant="outline" size="sm">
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
