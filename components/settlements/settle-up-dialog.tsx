"use client"

import React, { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { HandCoins, ArrowRight, ArrowLeftRight, AlertCircle } from "lucide-react"
import { Dialog, DialogTrigger, DialogContent, DialogFooter, DialogClose } from "@/components/ui/dialog/dialog"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { Input } from "@/components/ui/input/input"
import { Select } from "@/components/ui/select/select"
import { formatCents, parseDollarsToCents } from "@/lib/algorithms/split-calculator"
import { recordSettlementAction } from "@/actions/settlement.actions"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import styles from "./settle-up-dialog.module.css"

interface SettleUpDialogProps {
  currentUserId: string
  participants: ProfileSummary[]
  groupId?: string | null
  groupName?: string
  defaultPayerId?: string
  defaultPayeeId?: string
  defaultAmountCents?: number
  trigger?: React.ReactNode
}

export function SettleUpDialog({
  currentUserId,
  participants,
  groupId = null,
  groupName,
  defaultPayerId,
  defaultPayeeId,
  defaultAmountCents,
  trigger,
}: SettleUpDialogProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)

  const fallbackPayer =
    defaultPayerId || participants.find(p => p.id === currentUserId)?.id || participants[0]?.id || ""
  const fallbackPayee = defaultPayeeId || participants.find(p => p.id !== fallbackPayer)?.id || ""

  const [payerId, setPayerId] = useState(fallbackPayer)
  const [payeeId, setPayeeId] = useState(fallbackPayee)
  const [amountText, setAmountText] = useState(
    defaultAmountCents && defaultAmountCents > 0 ? (defaultAmountCents / 100).toFixed(2) : "",
  )
  const [notes, setNotes] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [awaitingClose, setAwaitingClose] = useState(false)

  useEffect(() => {
    if (!awaitingClose || isPending) return
    const frameId = requestAnimationFrame(() => {
      setAwaitingClose(false)
      setIsSubmitting(false)
      setOpen(false)
    })
    return () => cancelAnimationFrame(frameId)
  }, [awaitingClose, isPending])

  const handleOpenChange = (nextOpen: boolean) => {
    if ((isSubmitting || isPending || awaitingClose) && !nextOpen) return
    setOpen(nextOpen)
    if (nextOpen) {
      setPayerId(fallbackPayer)
      setPayeeId(fallbackPayee)
      setAmountText(defaultAmountCents && defaultAmountCents > 0 ? (defaultAmountCents / 100).toFixed(2) : "")
      setNotes("")
      setError(null)
      setIsSubmitting(false)
      setAwaitingClose(false)
    }
  }

  const participantOptions = useMemo(
    () =>
      participants.map(p => ({
        value: p.id,
        label: p.id === currentUserId ? `${p.full_name} (You)` : p.full_name,
        sublabel: `@${p.username}`,
      })),
    [participants, currentUserId],
  )

  const payerProfile = participants.find(p => p.id === payerId)
  const payeeProfile = participants.find(p => p.id === payeeId)
  const parsedAmountCents = parseDollarsToCents(amountText)

  const handlePayerChange = (nextPayerId: string) => {
    if (nextPayerId === payeeId) {
      setPayeeId(payerId)
    }
    setPayerId(nextPayerId)
  }

  const handlePayeeChange = (nextPayeeId: string) => {
    if (nextPayeeId === payerId) {
      setPayerId(payeeId)
    }
    setPayeeId(nextPayeeId)
  }

  const handleSwap = () => {
    if (!payerId || !payeeId || payerId === payeeId) return
    setPayerId(payeeId)
    setPayeeId(payerId)
  }

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (!payerId || !payeeId) {
      setError("Select both payer and recipient.")
      return
    }
    if (payerId === payeeId) {
      setError("Payer and recipient cannot be the same person.")
      return
    }
    if (!parsedAmountCents || parsedAmountCents <= 0) {
      setError("Enter a valid payment amount greater than $0.00.")
      return
    }

    setIsSubmitting(true)
    try {
      const res = await recordSettlementAction({
        groupId,
        payerId,
        payeeId,
        amountCents: parsedAmountCents,
        currency: "USD",
        notes: notes.trim() || undefined,
      })

      if (!res.success) {
        setError(res.error || "Could not record settlement.")
        setIsSubmitting(false)
        return
      }

      setIsSubmitting(false)
      setAwaitingClose(true)
      startTransition(() => {
        router.refresh()
      })
    } catch {
      setError("Failed to record settlement. Please try again.")
      setIsSubmitting(false)
    }
  }

  const isBusy = isSubmitting || isPending || awaitingClose

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="secondary" size="md">
            <HandCoins size={16} />
            <span>Settle Up</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent
        title="Settle Up"
        description={
          groupName
            ? `Record a payment in ${groupName} to balance shared expenses.`
            : "Record a direct 1-on-1 payment to settle up balances."
        }
      >
        <form onSubmit={handleSubmit} className={styles.form} noValidate>
          {error && (
            <div className={styles.errorBanner} role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Visual Payment Direction Preview */}
          <div className={styles.flowCard}>
            <div className={styles.party}>
              <span className={styles.partyRole}>Payer</span>
              <Avatar fallbackText={payerProfile?.full_name || "P"} src={payerProfile?.avatar_url} size="md" />
              <span className={styles.partyName}>
                {payerProfile ? (payerProfile.id === currentUserId ? "You" : payerProfile.full_name) : "Select"}
              </span>
            </div>

            <div className={styles.flowArrowCol}>
              <div className={styles.flowArrowBadge}>
                <ArrowRight size={16} />
              </div>
              <span className={styles.flowAmountPreview}>
                {parsedAmountCents && parsedAmountCents > 0 ? formatCents(parsedAmountCents) : "$0.00"}
              </span>
            </div>

            <div className={styles.party}>
              <span className={styles.partyRole}>Paid To</span>
              <Avatar fallbackText={payeeProfile?.full_name || "R"} src={payeeProfile?.avatar_url} size="md" />
              <span className={styles.partyName}>
                {payeeProfile ? (payeeProfile.id === currentUserId ? "You" : payeeProfile.full_name) : "Select"}
              </span>
            </div>
          </div>

          <div className={styles.fieldRow}>
            <span className={styles.partyRole}>Payment Parties</span>
            <button type="button" onClick={handleSwap} className={styles.swapBtn} disabled={participants.length < 2}>
              <ArrowLeftRight size={13} />
              <span>Swap payer/payee</span>
            </button>
          </div>

          <div className={styles.selectGrid}>
            <Select
              id="settlement-payer-select"
              label="Who paid?"
              value={payerId}
              onValueChange={handlePayerChange}
              options={participantOptions}
              placeholder="Select payer"
              disabled={participants.length < 2}
            />
            <Select
              id="settlement-payee-select"
              label="Who received?"
              value={payeeId}
              onValueChange={handlePayeeChange}
              options={participantOptions}
              placeholder="Select recipient"
              disabled={participants.length < 2}
            />
          </div>

          <Input
            id="settlement-amount"
            label="Amount ($)"
            type="text"
            inputMode="decimal"
            placeholder="0.00"
            value={amountText}
            onChange={e => setAmountText(e.target.value)}
            required
          />

          <Input
            id="settlement-notes"
            label="Notes (optional)"
            type="text"
            placeholder="e.g. Venmo, Cash, Zelle"
            value={notes}
            onChange={e => setNotes(e.target.value)}
            maxLength={300}
          />

          <DialogFooter>
            <DialogClose asChild>
              <Button type="button" variant="ghost" disabled={isBusy}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary" isLoading={isBusy} disabled={participants.length < 2}>
              Record Payment
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
