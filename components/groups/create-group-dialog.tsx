"use client"

import React, { useCallback, useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Users, AlertCircle } from "lucide-react"
import { Dialog, DialogTrigger, DialogContent, DialogFooter, DialogClose } from "@/components/ui/dialog/dialog"
import { Button } from "@/components/ui/button/button"
import { Input } from "@/components/ui/input/input"
import { UserSearchPicker } from "@/components/shared/user-search-picker"
import { createGroupAction } from "@/actions/group.actions"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import styles from "./group-dialogs.module.css"

interface CreateGroupDialogProps {
  trigger?: React.ReactNode
  redirectToDetail?: boolean
}

export function CreateGroupDialog({ trigger, redirectToDetail = true }: CreateGroupDialogProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [name, setName] = useState("")
  const [description, setDescription] = useState("")
  const [selectedMembers, setSelectedMembers] = useState<ProfileSummary[]>([])
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [awaitingClose, setAwaitingClose] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const resetForm = useCallback(() => {
    setName("")
    setDescription("")
    setSelectedMembers([])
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (name.trim().length < 2) {
      setError("Group name must be at least 2 characters.")
      return
    }

    setIsSubmitting(true)
    try {
      const res = await createGroupAction({
        name: name.trim(),
        description: description.trim(),
        memberIds: selectedMembers.map(m => m.id),
      })

      if (!res.success) {
        setError(res.error || "Failed to create group")
        setIsSubmitting(false)
        return
      }

      setIsSubmitting(false)
      setAwaitingClose(true)
      startTransition(() => {
        if (redirectToDetail && res.data?.groupId) {
          router.push(`/groups/${res.data.groupId}`)
        } else {
          router.refresh()
        }
      })
    } catch {
      setError("An unexpected error occurred. Please try again.")
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="primary" size="md">
            <Users size={16} />
            <span>Create Group</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent
        title="Create a new group"
        description="Start splitting shared bills for trips, apartments, or events."
      >
        <form onSubmit={handleSubmit} className={styles.form}>
          {error && (
            <div className={styles.errorBanner} role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          <Input
            label="Group Name"
            type="text"
            placeholder="e.g. Tokyo Trip, Roommates, Weekend Cabin"
            required
            value={name}
            onChange={e => setName(e.target.value)}
            maxLength={60}
          />

          <Input
            label="Description (optional)"
            type="text"
            placeholder="Shared dinners, flights, and stays"
            value={description}
            onChange={e => setDescription(e.target.value)}
            maxLength={240}
          />

          <UserSearchPicker
            mode="multi"
            label="Invite Members (optional)"
            placeholder="Search by name, @username, or email..."
            selectedUsers={selectedMembers}
            onAddUser={user => setSelectedMembers(prev => (prev.some(p => p.id === user.id) ? prev : [...prev, user]))}
            onRemoveUser={userId => setSelectedMembers(prev => prev.filter(p => p.id !== userId))}
          />

          <DialogFooter className={styles.footerActions}>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="md" disabled={isLoading}>
                Cancel
              </Button>
            </DialogClose>
            <Button
              type="submit"
              variant="primary"
              size="md"
              isLoading={isLoading}
              disabled={name.trim().length < 2 || isLoading}
            >
              Create Group
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
