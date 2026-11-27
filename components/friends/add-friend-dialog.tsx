"use client"

import React, { useCallback, useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { UserPlus, AlertCircle } from "lucide-react"
import { Dialog, DialogTrigger, DialogContent } from "@/components/ui/dialog/dialog"
import { Button } from "@/components/ui/button/button"
import { UserSearchPicker } from "@/components/shared/user-search-picker"
import { addFriendAction } from "@/actions/friend.actions"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import styles from "./friends.module.css"

interface AddFriendDialogProps {
  existingFriendIds: string[]
  trigger?: React.ReactNode
}

export function AddFriendDialog({ existingFriendIds, trigger }: AddFriendDialogProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [typedQuery, setTypedQuery] = useState("")
  const [submittingUserId, setSubmittingUserId] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [awaitingClose, setAwaitingClose] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = useCallback(() => {
    setTypedQuery("")
    setSubmittingUserId(null)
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

  const submitAddFriend = async (identifier: string, userId?: string) => {
    setError(null)
    const clean = identifier.trim()
    if (clean.length < 2) {
      setError("Enter a valid username or email address.")
      return
    }

    setIsSubmitting(true)
    if (userId) setSubmittingUserId(userId)

    try {
      const res = await addFriendAction({ identifier: clean })

      if (!res.success) {
        setError(res.error || "Could not add friend.")
        setIsSubmitting(false)
        setSubmittingUserId(null)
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
      setSubmittingUserId(null)
    }
  }

  const handlePickUser = (user: ProfileSummary) => {
    void submitAddFriend(user.username, user.id)
  }

  const handleFormSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    await submitAddFriend(typedQuery)
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="primary" size="md">
            <UserPlus size={16} />
            <span>Add Friend</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent title="Add a friend" description="Search for a person and click their name to connect right away.">
        <form onSubmit={handleFormSubmit} className={styles.form}>
          {error && (
            <div className={styles.errorBanner} role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <UserSearchPicker
            mode="single"
            label="Friend (@username, name, or email)"
            placeholder="e.g. jane_doe or splitr_jane_doe@maildrop.cc"
            value={typedQuery}
            onValueChange={setTypedQuery}
            onAddUser={handlePickUser}
            excludeUserIds={existingFriendIds}
            actionLabel="Add Friend"
            submittingUserId={submittingUserId}
            disabled={isLoading}
            clearOnSelect={false}
          />
        </form>
      </DialogContent>
    </Dialog>
  )
}
