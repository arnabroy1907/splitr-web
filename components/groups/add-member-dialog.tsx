"use client"

import React, { useCallback, useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { UserPlus, AlertCircle } from "lucide-react"
import { Dialog, DialogTrigger, DialogContent, DialogFooter, DialogClose } from "@/components/ui/dialog/dialog"
import { Button } from "@/components/ui/button/button"
import { UserSearchPicker } from "@/components/shared/user-search-picker"
import { addMembersAction } from "@/actions/group.actions"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import styles from "./group-dialogs.module.css"

interface AddMemberDialogProps {
  groupId: string
  existingMemberIds: string[]
  trigger?: React.ReactNode
}

export function AddMemberDialog({ groupId, existingMemberIds, trigger }: AddMemberDialogProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [selectedUsers, setSelectedUsers] = useState<ProfileSummary[]>([])
  const [typedQuery, setTypedQuery] = useState("")
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [awaitingClose, setAwaitingClose] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = useCallback(() => {
    setSelectedUsers([])
    setTypedQuery("")
    setError(null)
  }, [])

  useEffect(() => {
    if (!awaitingClose || isPending) return
    const frameId = requestAnimationFrame(() => {
      setAwaitingClose(false)
      setOpen(false)
      resetForm()
    })
    return () => cancelAnimationFrame(frameId)
  }, [awaitingClose, isPending, resetForm])

  const isLoading = isSubmitting || isPending || awaitingClose

  const handleOpenChange = (nextOpen: boolean) => {
    if (isLoading && !nextOpen) return
    setOpen(nextOpen)
    if (!nextOpen) {
      resetForm()
    }
  }

  const canSubmit = selectedUsers.length > 0 || typedQuery.trim().length >= 2

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!canSubmit) {
      setError("Select at least one user or enter a username / email.")
      return
    }

    setIsSubmitting(true)
    try {
      const res = await addMembersAction({
        groupId,
        memberIds: selectedUsers.map(u => u.id),
        fallbackIdentifier: typedQuery.trim().length >= 2 ? typedQuery.trim() : undefined,
      })

      if (!res.success) {
        setError(res.error || "Could not add selected members.")
        setIsSubmitting(false)
        return
      }

      setIsSubmitting(false)
      setAwaitingClose(true)
      startTransition(() => {
        router.refresh()
      })
    } catch {
      setError("An unexpected error occurred. Please try again.")
      setIsSubmitting(false)
    }
  }

  const submitLabel =
    selectedUsers.length > 1
      ? `Invite ${selectedUsers.length} Members`
      : selectedUsers.length === 1
        ? "Invite Member"
        : "Add to Group"

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="secondary" size="md">
            <UserPlus size={16} />
            <span>Invite Member</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent
        title="Invite members to group"
        description="Search and select one or more Splitr users to add them to this group."
      >
        <form onSubmit={handleSubmit} className={styles.form}>
          {error && (
            <div className={styles.errorBanner} role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <UserSearchPicker
            mode="multi"
            label="Invite Members (search by name, @username, or email)"
            placeholder="e.g. john_doe or splitr_john_doe@maildrop.cc"
            value={typedQuery}
            onValueChange={setTypedQuery}
            selectedUsers={selectedUsers}
            onAddUser={user => setSelectedUsers(prev => (prev.some(p => p.id === user.id) ? prev : [...prev, user]))}
            onRemoveUser={userId => setSelectedUsers(prev => prev.filter(p => p.id !== userId))}
            excludeUserIds={existingMemberIds}
          />

          <DialogFooter className={styles.footerActions}>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="md" disabled={isLoading}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary" size="md" isLoading={isLoading} disabled={!canSubmit || isLoading}>
              {submitLabel}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
