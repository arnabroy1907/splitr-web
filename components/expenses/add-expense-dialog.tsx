"use client"

import React, { useCallback, useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { PlusCircle, AlertCircle, Check, Users, UserCheck, UserPlus, ArrowLeft } from "lucide-react"
import { Dialog, DialogTrigger, DialogContent, DialogFooter, DialogClose } from "@/components/ui/dialog/dialog"
import { Button } from "@/components/ui/button/button"
import { Input } from "@/components/ui/input/input"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Select } from "@/components/ui/select/select"
import { CurrencyAmountInput } from "@/components/ui/currency-amount-input/currency-amount-input"
import { DatePicker } from "@/components/ui/date-picker/date-picker"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs/tabs"
import { UserSearchPicker } from "@/components/shared/user-search-picker"
import { DEFAULT_CURRENCY, getCurrencySymbol } from "@/lib/constants/currencies"
import { useExpenseStore } from "@/lib/store/use-expense-store"
import {
  calculateEqualSplit,
  calculatePercentageSplit,
  formatCents,
  parseDollarsToCents,
  SplitMode,
} from "@/lib/algorithms/split-calculator"
import { EXPENSE_CATEGORIES, ExpenseCategory, type CreateExpenseDTO } from "@/server/dtos/expense.dto"
import { createExpenseAction, updateExpenseAction } from "@/actions/expense.actions"
import { addFriendAction } from "@/actions/friend.actions"
import { enqueueOfflineExpense } from "@/lib/offline/expense-queue"
import { requestExpenseBackgroundSync } from "@/components/pwa/service-worker-registrar"
import type { ExpenseWithDetails } from "@/server/daos/expense.dao"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import styles from "./add-expense-dialog.module.css"

export interface ExpenseContextGroup {
  id: string
  name: string
  members: ProfileSummary[]
}

interface AddExpenseDialogProps {
  currentUser: ProfileSummary
  lockedGroup?: ExpenseContextGroup
  lockedFriend?: ProfileSummary
  availableGroups?: ExpenseContextGroup[]
  availableFriends?: ProfileSummary[]
  expenseToEdit?: ExpenseWithDetails
  trigger?: React.ReactNode
}

const CATEGORY_LABELS: Record<ExpenseCategory, string> = {
  general: "General",
  food: "Food & Dining",
  transport: "Transport",
  lodging: "Lodging",
  utilities: "Utilities",
  entertainment: "Entertainment",
  shopping: "Shopping",
}

export function AddExpenseDialog({
  currentUser,
  lockedGroup,
  lockedFriend,
  availableGroups = [],
  availableFriends = [],
  expenseToEdit,
  trigger,
}: AddExpenseDialogProps) {
  const isEditMode = Boolean(expenseToEdit)
  const router = useRouter()
  const [open, setOpen] = useState(false)

  // Target scope selection (when opened from Dashboard without a lockedGroup or lockedFriend)
  const [contextMode, setContextMode] = useState<"group" | "friend">(
    lockedFriend ? "friend" : lockedGroup || availableGroups.length > 0 ? "group" : "friend",
  )
  const [selectedGroupId, setSelectedGroupId] = useState<string>(lockedGroup?.id || availableGroups[0]?.id || "")
  const [selectedFriendId, setSelectedFriendId] = useState<string>(lockedFriend?.id || availableFriends[0]?.id || "")
  const [addedFriends, setAddedFriends] = useState<ProfileSummary[]>([])
  const [isAddingNewFriend, setIsAddingNewFriend] = useState(false)
  const [friendSearchQuery, setFriendSearchQuery] = useState("")
  const [submittingFriendId, setSubmittingFriendId] = useState<string | null>(null)
  const [isOffline, setIsOffline] = useState(false)

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false)
    })
    const onOnline = () => setIsOffline(false)
    const onOffline = () => setIsOffline(true)
    window.addEventListener("online", onOnline)
    window.addEventListener("offline", onOffline)
    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener("online", onOnline)
      window.removeEventListener("offline", onOffline)
    }
  }, [])

  const mergedFriends = useMemo(() => {
    const seen = new Set<string>()
    const combined: ProfileSummary[] = []
    for (const friend of [...addedFriends, ...availableFriends]) {
      if (!seen.has(friend.id)) {
        seen.add(friend.id)
        combined.push(friend)
      }
    }
    return combined
  }, [addedFriends, availableFriends])

  // Narrow Zustand selectors
  const description = useExpenseStore(s => s.description)
  const amountText = useExpenseStore(s => s.amountText)
  const currency = useExpenseStore(s => s.currency)
  const category = useExpenseStore(s => s.category)
  const expenseDate = useExpenseStore(s => s.expenseDate)
  const paidById = useExpenseStore(s => s.paidById)
  const splitType = useExpenseStore(s => s.splitType)
  const selectedParticipantIds = useExpenseStore(s => s.selectedParticipantIds)
  const exactInputs = useExpenseStore(s => s.exactInputs)
  const percentInputs = useExpenseStore(s => s.percentInputs)

  const syncParticipants = useExpenseStore(s => s.syncParticipants)
  const setDescription = useExpenseStore(s => s.setDescription)
  const setAmountText = useExpenseStore(s => s.setAmountText)
  const setCurrency = useExpenseStore(s => s.setCurrency)
  const setCategory = useExpenseStore(s => s.setCategory)
  const setExpenseDate = useExpenseStore(s => s.setExpenseDate)
  const setPaidById = useExpenseStore(s => s.setPaidById)
  const setSplitType = useExpenseStore(s => s.setSplitType)
  const toggleParticipant = useExpenseStore(s => s.toggleParticipant)
  const setExactInput = useExpenseStore(s => s.setExactInput)
  const setPercentInput = useExpenseStore(s => s.setPercentInput)
  const splitEvenlyIntoInputs = useExpenseStore(s => s.splitEvenlyIntoInputs)
  const initFromExpense = useExpenseStore(s => s.initFromExpense)
  const resetStore = useExpenseStore(s => s.reset)

  const [isSubmitting, setIsSubmitting] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [awaitingClose, setAwaitingClose] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const activeGroup = useMemo(() => {
    if (lockedGroup) return lockedGroup
    if (lockedFriend) return null
    if (contextMode === "group") {
      return availableGroups.find(g => g.id === selectedGroupId) || null
    }
    return null
  }, [lockedGroup, lockedFriend, contextMode, availableGroups, selectedGroupId])

  const activeFriend = useMemo(() => {
    if (lockedFriend) return lockedFriend
    if (lockedGroup || contextMode !== "friend") return null
    return mergedFriends.find(f => f.id === selectedFriendId) || null
  }, [lockedGroup, lockedFriend, contextMode, mergedFriends, selectedFriendId])

  const rosterProfiles: ProfileSummary[] = useMemo(() => {
    if (lockedGroup) {
      return lockedGroup.members
    }
    if (lockedFriend && !expenseToEdit) {
      return [currentUser, lockedFriend]
    }
    if (expenseToEdit) {
      const map = new Map<string, ProfileSummary>()
      map.set(expenseToEdit.paidByProfile.id, expenseToEdit.paidByProfile)
      for (const s of expenseToEdit.splits) {
        map.set(s.profile.id, s.profile)
      }
      map.set(currentUser.id, currentUser)
      return Array.from(map.values())
    }
    if (activeGroup) {
      return activeGroup.members
    }
    if (activeFriend) {
      return [currentUser, activeFriend]
    }
    return [currentUser]
  }, [lockedGroup, lockedFriend, expenseToEdit, activeGroup, activeFriend, currentUser])

  const defaultUserCurrency =
    typeof currentUser.metadata?.preferred_currency === "string"
      ? currentUser.metadata.preferred_currency
      : DEFAULT_CURRENCY

  const initializeForRoster = useCallback(
    (profiles: ProfileSummary[]) => {
      syncParticipants(
        profiles.map(p => p.id),
        currentUser.id,
        defaultUserCurrency,
      )
    },
    [currentUser.id, defaultUserCurrency, syncParticipants],
  )

  useEffect(() => {
    if (open && !isEditMode) {
      initializeForRoster(rosterProfiles)
    }
  }, [open, isEditMode, rosterProfiles, initializeForRoster])

  useEffect(() => {
    if (!awaitingClose || isPending) return
    const frameId = requestAnimationFrame(() => {
      setAwaitingClose(false)
      setOpen(false)
      setError(null)
      setAddedFriends([])
      setIsAddingNewFriend(false)
      setFriendSearchQuery("")
      setSubmittingFriendId(null)
      resetStore()
    })
    return () => cancelAnimationFrame(frameId)
  }, [awaitingClose, isPending, resetStore])

  const isLoading = isSubmitting || isPending || awaitingClose
  const isAddingFriend = submittingFriendId !== null

  const handleOpenChange = (nextOpen: boolean) => {
    if ((isLoading || isAddingFriend) && !nextOpen) return
    setOpen(nextOpen)
    setError(null)
    if (nextOpen && expenseToEdit) {
      initFromExpense(
        expenseToEdit,
        rosterProfiles.map(p => p.id),
      )
    } else if (!nextOpen) {
      const hadAddedFriends = addedFriends.length > 0
      setAddedFriends([])
      setIsAddingNewFriend(false)
      setFriendSearchQuery("")
      setSubmittingFriendId(null)
      resetStore()
      if (hadAddedFriends) {
        startTransition(() => {
          router.refresh()
        })
      }
    }
  }

  const handlePickSearchedFriend = async (user: ProfileSummary) => {
    setError(null)
    const alreadyConnected = mergedFriends.some(f => f.id === user.id)
    if (alreadyConnected) {
      setSelectedFriendId(user.id)
      setIsAddingNewFriend(false)
      setFriendSearchQuery("")
      return
    }

    setSubmittingFriendId(user.id)
    try {
      const res = await addFriendAction({ identifier: user.username })
      if (!res.success) {
        setError(res.error || "Could not add friend.")
        setSubmittingFriendId(null)
        return
      }
      setAddedFriends(prev => (prev.some(f => f.id === user.id) ? prev : [user, ...prev]))
      setSelectedFriendId(user.id)
      setIsAddingNewFriend(false)
      setFriendSearchQuery("")
      setSubmittingFriendId(null)
    } catch {
      setError("Failed to connect friend. Please try again.")
      setSubmittingFriendId(null)
    }
  }

  const totalCents = parseDollarsToCents(amountText) || 0

  // Live preview calculations
  const equalPreviewMap = useMemo(() => {
    if (totalCents <= 0 || selectedParticipantIds.length === 0) return {}
    try {
      const splits = calculateEqualSplit(totalCents, selectedParticipantIds)
      return Object.fromEntries(splits.map(s => [s.userId, s.amountOwedCents]))
    } catch {
      return {}
    }
  }, [totalCents, selectedParticipantIds])

  const exactAllocatedCents = useMemo(() => {
    return selectedParticipantIds.reduce((sum, id) => {
      const val = parseDollarsToCents(exactInputs[id] || "0")
      return sum + (val ?? 0)
    }, 0)
  }, [selectedParticipantIds, exactInputs])

  const exactRemainingCents = totalCents - exactAllocatedCents

  const percentAllocatedBps = useMemo(() => {
    return selectedParticipantIds.reduce((sum, id) => {
      const num = Number(percentInputs[id] || "0")
      if (!Number.isFinite(num) || num < 0) return sum
      return sum + Math.round(num * 100)
    }, 0)
  }, [selectedParticipantIds, percentInputs])

  const percentRemainingBps = 10000 - percentAllocatedBps

  const percentagePreviewMap = useMemo(() => {
    if (totalCents <= 0 || percentAllocatedBps !== 10000 || selectedParticipantIds.length === 0) {
      return {}
    }
    try {
      const splits = calculatePercentageSplit(
        totalCents,
        selectedParticipantIds.map(id => ({
          userId: id,
          percentage: Number(percentInputs[id] || "0"),
        })),
      )
      return Object.fromEntries(splits.map(s => [s.userId, s.amountOwedCents]))
    } catch {
      return {}
    }
  }, [totalCents, percentAllocatedBps, selectedParticipantIds, percentInputs])

  const hasValidContext = isEditMode
    ? rosterProfiles.length >= 1
    : lockedGroup || lockedFriend
      ? true
      : Boolean(activeGroup || activeFriend)

  const isSplitValid =
    totalCents > 0 &&
    selectedParticipantIds.length > 0 &&
    (splitType === "EQUAL" ||
      (splitType === "EXACT" && exactRemainingCents === 0) ||
      (splitType === "PERCENTAGE" && percentRemainingBps === 0))

  const canSubmit = hasValidContext && description.trim().length >= 1 && isSplitValid && !isLoading && !isAddingFriend

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setError(null)

    if (totalCents <= 0) {
      setError(`Enter an amount greater than ${formatCents(0, currency)}.`)
      return
    }

    if (splitType === "EXACT" && exactRemainingCents !== 0) {
      setError(`Exact amounts must equal ${formatCents(totalCents, currency)}.`)
      return
    }

    if (splitType === "PERCENTAGE" && percentRemainingBps !== 0) {
      setError("Percentages must add up to exactly 100.00%.")
      return
    }

    setIsSubmitting(true)
    const participantsPayload = selectedParticipantIds.map(id => {
      if (splitType === "EXACT") {
        return {
          userId: id,
          amountCents: parseDollarsToCents(exactInputs[id] || "0") ?? 0,
        }
      }
      if (splitType === "PERCENTAGE") {
        return {
          userId: id,
          percentage: Number(percentInputs[id] || "0"),
        }
      }
      return { userId: id }
    })

    const createPayload: CreateExpenseDTO = {
      groupId: activeGroup ? activeGroup.id : null,
      description: description.trim(),
      amountCents: totalCents,
      currency,
      paidBy: paidById || currentUser.id,
      splitType,
      expenseDate,
      category,
      participants: participantsPayload,
    }

    const queueDraftOffline = async () => {
      const contextLabel = activeGroup ? activeGroup.name : activeFriend ? `with ${activeFriend.full_name}` : "Direct"
      await enqueueOfflineExpense({
        userId: currentUser.id,
        payload: createPayload,
        contextLabel,
      })
      void requestExpenseBackgroundSync()
      setIsSubmitting(false)
      setOpen(false)
      setError(null)
      setAddedFriends([])
      setIsAddingNewFriend(false)
      setFriendSearchQuery("")
      setSubmittingFriendId(null)
      resetStore()
    }

    try {
      if (!expenseToEdit && typeof navigator !== "undefined" && !navigator.onLine) {
        await queueDraftOffline()
        return
      }

      const res = expenseToEdit
        ? await updateExpenseAction({
            expenseId: expenseToEdit.id,
            groupId: expenseToEdit.group_id,
            description: description.trim(),
            amountCents: totalCents,
            currency,
            paidBy: paidById || currentUser.id,
            splitType,
            expenseDate,
            category,
            participants: participantsPayload,
          })
        : await createExpenseAction(createPayload)

      if (!res.success) {
        setError(res.error || "Could not save expense.")
        setIsSubmitting(false)
        return
      }

      setIsSubmitting(false)
      setAwaitingClose(true)
      startTransition(() => {
        router.refresh()
      })
    } catch {
      if (!expenseToEdit && typeof navigator !== "undefined" && !navigator.onLine) {
        try {
          await queueDraftOffline()
          return
        } catch {
          // Fall through to error banner if IndexedDB also fails
        }
      }
      setError("An unexpected error occurred. Please try again.")
      setIsSubmitting(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={handleOpenChange}>
      <DialogTrigger asChild>
        {trigger || (
          <Button variant="primary" size="md">
            <PlusCircle size={16} />
            <span>Add Expense</span>
          </Button>
        )}
      </DialogTrigger>

      <DialogContent
        title={isEditMode ? "Edit expense" : "Add an expense"}
        description={
          isEditMode
            ? "Update amount, payer, date, or how this expense is split."
            : lockedGroup
              ? `Split a bill inside ${lockedGroup.name}`
              : lockedFriend
                ? `Split a direct expense with ${lockedFriend.full_name}`
                : "Log a shared bill with a group or a friend"
        }
      >
        <form onSubmit={handleSubmit} className={styles.form}>
          {error && (
            <div className={styles.errorBanner} role="alert">
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}

          {/* Target selector when opened from Dashboard in create mode */}
          {!lockedGroup && !lockedFriend && !isEditMode && (
            <div className={styles.contextSection}>
              <div className={styles.contextModeRow}>
                <button
                  type="button"
                  onClick={() => {
                    setContextMode("group")
                    setIsAddingNewFriend(false)
                  }}
                  disabled={availableGroups.length === 0}
                  className={contextMode === "group" ? styles.modePillActive : styles.modePill}
                >
                  <Users size={14} />
                  <span>Group ({availableGroups.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setContextMode("friend")
                    if (!selectedFriendId && mergedFriends.length > 0) {
                      setSelectedFriendId(mergedFriends[0].id)
                    }
                  }}
                  className={contextMode === "friend" ? styles.modePillActive : styles.modePill}
                >
                  <UserCheck size={14} />
                  <span>Friend ({mergedFriends.length})</span>
                </button>
              </div>

              {contextMode === "group" && availableGroups.length > 0 && (
                <Select
                  id="expense-group-select"
                  value={selectedGroupId}
                  onValueChange={setSelectedGroupId}
                  options={availableGroups.map(g => ({
                    value: g.id,
                    label: g.name,
                    sublabel: `${g.members.length} members`,
                  }))}
                />
              )}

              {contextMode === "friend" && (
                <>
                  {mergedFriends.length > 0 && !isAddingNewFriend ? (
                    <div className={styles.fieldStack}>
                      <div className={styles.friendHeaderRow}>
                        <span className={styles.fieldLabel}>Friend</span>
                        <button
                          type="button"
                          onClick={() => {
                            setError(null)
                            setIsAddingNewFriend(true)
                          }}
                          className={styles.inlineActionBtn}
                        >
                          <UserPlus size={13} />
                          <span>Add new friend</span>
                        </button>
                      </div>
                      <Select
                        id="expense-friend-select"
                        value={selectedFriendId}
                        onValueChange={setSelectedFriendId}
                        options={mergedFriends.map(f => ({
                          value: f.id,
                          label: f.full_name,
                          sublabel: `@${f.username}`,
                        }))}
                      />
                    </div>
                  ) : (
                    <div className={styles.inlineFriendBox}>
                      {mergedFriends.length > 0 && (
                        <div className={styles.friendHeaderRow}>
                          <span className={styles.fieldLabel}>Find &amp; add friend</span>
                          <button
                            type="button"
                            disabled={isAddingFriend}
                            onClick={() => {
                              setIsAddingNewFriend(false)
                              setFriendSearchQuery("")
                            }}
                            className={styles.inlineActionBtn}
                          >
                            <ArrowLeft size={13} />
                            <span>Back to friends ({mergedFriends.length})</span>
                          </button>
                        </div>
                      )}
                      <UserSearchPicker
                        mode="single"
                        label={mergedFriends.length > 0 ? "" : "Find a friend to add & split with"}
                        placeholder="Search by name, @username, or email"
                        value={friendSearchQuery}
                        onValueChange={setFriendSearchQuery}
                        excludeUserIds={[currentUser.id]}
                        actionLabel="Add & select"
                        submittingUserId={submittingFriendId}
                        disabled={isLoading || isAddingFriend}
                        clearOnSelect={false}
                        onAddUser={handlePickSearchedFriend}
                      />
                      {!activeFriend && (
                        <span className={styles.helperHint}>
                          Search for a Splitr user above to add them as a friend and select them here.
                        </span>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          <Input
            label="Description"
            type="text"
            placeholder="e.g. Dinner at Nobu, Uber ride, Groceries"
            required
            value={description}
            onChange={e => setDescription(e.target.value)}
            maxLength={120}
          />

          <div className={styles.twoCol}>
            <CurrencyAmountInput
              id="expense-amount-input"
              label="Amount"
              currency={currency}
              onCurrencyChange={setCurrency}
              value={amountText}
              onValueChange={setAmountText}
              required
              disabled={isLoading}
            />

            <DatePicker id="expense-date" label="Date" value={expenseDate} onValueChange={setExpenseDate} />
          </div>

          <div className={styles.twoCol}>
            <Select
              id="paid-by-select"
              label="Paid by"
              value={paidById}
              onValueChange={setPaidById}
              options={rosterProfiles.map(p => ({
                value: p.id,
                label: p.id === currentUser.id ? `${p.full_name} (You)` : p.full_name,
                sublabel: `@${p.username}`,
              }))}
            />

            <Select
              id="category-select"
              label="Category"
              value={category}
              onValueChange={val => setCategory(val as ExpenseCategory)}
              options={EXPENSE_CATEGORIES.map(cat => ({
                value: cat,
                label: CATEGORY_LABELS[cat],
              }))}
            />
          </div>

          {/* Split Mode Selector Tabs */}
          <div className={styles.splitSection}>
            <div className={styles.splitHeader}>
              <span className={styles.fieldLabel}>Split method</span>
              {splitType !== "EQUAL" && totalCents > 0 && (
                <button type="button" onClick={splitEvenlyIntoInputs} className={styles.distributeBtn}>
                  Distribute evenly
                </button>
              )}
            </div>

            <Tabs value={splitType} onValueChange={val => setSplitType(val as SplitMode)}>
              <TabsList>
                <TabsTrigger value="EQUAL">Equal</TabsTrigger>
                <TabsTrigger value="EXACT">Exact ({getCurrencySymbol(currency).trim()})</TabsTrigger>
                <TabsTrigger value="PERCENTAGE">Percent (%)</TabsTrigger>
              </TabsList>

              {/* EQUAL TAB */}
              <TabsContent value="EQUAL" className={styles.tabBody}>
                <div className={styles.participantsList}>
                  {rosterProfiles.map(person => {
                    const isIncluded = selectedParticipantIds.includes(person.id)
                    const shareCents = equalPreviewMap[person.id] ?? 0

                    return (
                      <button
                        key={person.id}
                        type="button"
                        onClick={() => toggleParticipant(person.id)}
                        className={isIncluded ? styles.participantRowActive : styles.participantRow}
                      >
                        <div className={styles.participantLeft}>
                          <span className={isIncluded ? styles.checkboxChecked : styles.checkbox}>
                            {isIncluded && <Check size={12} />}
                          </span>
                          <Avatar fallbackText={person.full_name} src={person.avatar_url} size="sm" />
                          <span className={styles.participantName}>
                            {person.id === currentUser.id ? "You" : person.full_name}
                          </span>
                        </div>
                        <span className={styles.sharePreview}>
                          {isIncluded && totalCents > 0 ? formatCents(shareCents, currency) : formatCents(0, currency)}
                        </span>
                      </button>
                    )
                  })}
                </div>
              </TabsContent>

              {/* EXACT AMOUNTS TAB */}
              <TabsContent value="EXACT" className={styles.tabBody}>
                <div
                  className={exactRemainingCents === 0 && totalCents > 0 ? styles.allocationOk : styles.allocationWarn}
                >
                  {totalCents <= 0
                    ? "Enter total amount above first"
                    : exactRemainingCents === 0
                      ? `Full amount allocated (${formatCents(totalCents, currency)})`
                      : exactRemainingCents > 0
                        ? `${formatCents(exactRemainingCents, currency)} left to allocate`
                        : `${formatCents(Math.abs(exactRemainingCents), currency)} over total`}
                </div>

                <div className={styles.participantsList}>
                  {rosterProfiles.map(person => {
                    const isIncluded = selectedParticipantIds.includes(person.id)
                    return (
                      <div key={person.id} className={styles.inputRow}>
                        <button
                          type="button"
                          onClick={() => toggleParticipant(person.id)}
                          className={styles.participantToggleBtn}
                        >
                          <span className={isIncluded ? styles.checkboxChecked : styles.checkbox}>
                            {isIncluded && <Check size={12} />}
                          </span>
                          <Avatar fallbackText={person.full_name} src={person.avatar_url} size="sm" />
                          <span className={styles.participantName}>
                            {person.id === currentUser.id ? "You" : person.full_name}
                          </span>
                        </button>

                        {isIncluded && (
                          <div className={styles.miniInputWrap}>
                            <span className={styles.miniPrefix}>{getCurrencySymbol(currency).trim()}</span>
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="0.00"
                              value={exactInputs[person.id] || ""}
                              onChange={e => setExactInput(person.id, e.target.value)}
                              className={styles.miniInput}
                            />
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </TabsContent>

              {/* PERCENTAGE TAB */}
              <TabsContent value="PERCENTAGE" className={styles.tabBody}>
                <div className={percentRemainingBps === 0 ? styles.allocationOk : styles.allocationWarn}>
                  {percentRemainingBps === 0
                    ? "100.00% allocated"
                    : percentRemainingBps > 0
                      ? `${(percentRemainingBps / 100).toFixed(2)}% remaining`
                      : `${(Math.abs(percentRemainingBps) / 100).toFixed(2)}% over 100%`}
                </div>

                <div className={styles.participantsList}>
                  {rosterProfiles.map(person => {
                    const isIncluded = selectedParticipantIds.includes(person.id)
                    const previewCents = percentagePreviewMap[person.id]
                    return (
                      <div key={person.id} className={styles.inputRow}>
                        <button
                          type="button"
                          onClick={() => toggleParticipant(person.id)}
                          className={styles.participantToggleBtn}
                        >
                          <span className={isIncluded ? styles.checkboxChecked : styles.checkbox}>
                            {isIncluded && <Check size={12} />}
                          </span>
                          <Avatar fallbackText={person.full_name} src={person.avatar_url} size="sm" />
                          <div className={styles.pctNameCol}>
                            <span className={styles.participantName}>
                              {person.id === currentUser.id ? "You" : person.full_name}
                            </span>
                            {isIncluded && previewCents !== undefined && (
                              <span className={styles.pctSubCents}>{formatCents(previewCents, currency)}</span>
                            )}
                          </div>
                        </button>

                        {isIncluded && (
                          <div className={styles.miniInputWrap}>
                            <input
                              type="text"
                              inputMode="decimal"
                              placeholder="0"
                              value={percentInputs[person.id] || ""}
                              onChange={e => setPercentInput(person.id, e.target.value)}
                              className={styles.miniInput}
                            />
                            <span className={styles.miniSuffix}>%</span>
                          </div>
                        )}
                      </div>
                    )
                  })}
                </div>
              </TabsContent>
            </Tabs>
          </div>

          {isOffline && !isEditMode && (
            <div className={styles.offlineHint} role="status">
              You are offline — saving keeps this expense on your device and syncs automatically when you&apos;re back
              online.
            </div>
          )}

          <DialogFooter className={styles.footerActions}>
            <DialogClose asChild>
              <Button type="button" variant="ghost" size="md" disabled={isLoading}>
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary" size="md" isLoading={isLoading} disabled={!canSubmit}>
              {isEditMode ? "Save Changes" : isOffline ? "Save Offline" : "Save Expense"}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
