"use client"

import React, { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Shield, ShieldPlus, ShieldOff, UserMinus, AlertCircle } from "lucide-react"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { removeMemberAction, updateMemberRoleAction } from "@/actions/group.actions"
import type { GroupMemberWithProfile } from "@/server/daos/group.dao"
import styles from "./member-roster.module.css"

interface MemberRosterProps {
  groupId: string
  members: GroupMemberWithProfile[]
  currentUserId: string
  currentUserRole: "admin" | "member"
}

type PendingAction = {
  userId: string
  type: "remove" | "role"
}

export function MemberRoster({ groupId, members, currentUserId, currentUserRole }: MemberRosterProps) {
  const router = useRouter()
  const [pendingAction, setPendingAction] = useState<PendingAction | null>(null)
  const [isPending, startTransition] = useTransition()
  const [awaitingRefresh, setAwaitingRefresh] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!awaitingRefresh || isPending) return
    const frameId = requestAnimationFrame(() => {
      setAwaitingRefresh(false)
      setPendingAction(null)
    })
    return () => cancelAnimationFrame(frameId)
  }, [awaitingRefresh, isPending])

  const isAnyBusy = pendingAction !== null || isPending || awaitingRefresh

  const handleRemove = async (userId: string) => {
    setError(null)
    setPendingAction({ userId, type: "remove" })
    try {
      const res = await removeMemberAction({ groupId, userId })
      if (!res.success) {
        setError(res.error || "Could not remove member.")
        setPendingAction(null)
        return
      }

      setAwaitingRefresh(true)
      startTransition(() => {
        if (userId === currentUserId) {
          router.push("/groups")
        } else {
          router.refresh()
        }
      })
    } catch {
      setError("Failed to remove member. Please try again.")
      setPendingAction(null)
    }
  }

  const handleRoleChange = async (userId: string, nextRole: "admin" | "member") => {
    setError(null)
    setPendingAction({ userId, type: "role" })
    try {
      const res = await updateMemberRoleAction({
        groupId,
        userId,
        role: nextRole,
      })
      if (!res.success) {
        setError(res.error || "Could not update member role.")
        setPendingAction(null)
        return
      }

      setAwaitingRefresh(true)
      startTransition(() => {
        router.refresh()
      })
    } catch {
      setError("Failed to update member role. Please try again.")
      setPendingAction(null)
    }
  }

  return (
    <div className={styles.wrapper}>
      {error && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className={styles.list}>
        {members.map(member => {
          const isSelf = member.user_id === currentUserId
          const isAdmin = currentUserRole === "admin"
          const canRemove = isSelf || isAdmin
          const canPromote = isAdmin && member.role === "member"
          const canDemote = isAdmin && member.role === "admin" && !isSelf

          const isRoleBusy = pendingAction?.userId === member.user_id && pendingAction.type === "role"
          const isRemoveBusy = pendingAction?.userId === member.user_id && pendingAction.type === "remove"

          const city =
            member.profile.metadata && typeof member.profile.metadata.city === "string"
              ? member.profile.metadata.city
              : null

          return (
            <div key={member.id} className={styles.row}>
              <div className={styles.memberLeft}>
                <Avatar fallbackText={member.profile.full_name} src={member.profile.avatar_url} size="md" />
                <div className={styles.memberMeta}>
                  <div className={styles.nameLine}>
                    <span className={styles.name}>{member.profile.full_name}</span>
                    {isSelf && <span className={styles.youTag}>You</span>}
                    {member.role === "admin" && (
                      <span className={styles.adminBadge}>
                        <Shield size={11} />
                        <span>Admin</span>
                      </span>
                    )}
                  </div>
                  <span className={styles.subtext}>
                    @{member.profile.username}
                    {city ? ` • ${city}` : ""}
                  </span>
                </div>
              </div>

              {(canPromote || canDemote || canRemove) && (
                <div className={styles.rowActions}>
                  {canPromote && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRoleChange(member.user_id, "admin")}
                      isLoading={isRoleBusy}
                      disabled={isAnyBusy}
                      className={styles.promoteBtn}
                      title={`Make ${member.profile.full_name} an admin`}
                    >
                      <ShieldPlus size={15} />
                      <span>Make Admin</span>
                    </Button>
                  )}

                  {canDemote && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRoleChange(member.user_id, "member")}
                      isLoading={isRoleBusy}
                      disabled={isAnyBusy}
                      className={styles.demoteBtn}
                      title={`Remove admin access from ${member.profile.full_name}`}
                    >
                      <ShieldOff size={15} />
                      <span>Remove Admin</span>
                    </Button>
                  )}

                  {canRemove && (
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      onClick={() => handleRemove(member.user_id)}
                      isLoading={isRemoveBusy}
                      disabled={isAnyBusy}
                      className={styles.removeBtn}
                      title={isSelf ? "Leave group" : `Remove ${member.profile.full_name}`}
                    >
                      <UserMinus size={15} />
                      <span>{isSelf ? "Leave" : "Remove"}</span>
                    </Button>
                  )}
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
