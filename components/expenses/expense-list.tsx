"use client"

import React, { useEffect, useMemo, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import {
  UtensilsCrossed,
  Car,
  Bed,
  Zap,
  Film,
  ShoppingBag,
  Receipt,
  Pencil,
  Trash2,
  ChevronDown,
  ChevronUp,
  AlertCircle,
  HandCoins,
} from "lucide-react"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { AddExpenseDialog, ExpenseContextGroup } from "@/components/expenses/add-expense-dialog"
import { formatCents } from "@/lib/algorithms/split-calculator"
import { deleteExpenseAction } from "@/actions/expense.actions"
import type { ExpenseWithDetails } from "@/server/daos/expense.dao"
import type { SettlementWithDetails } from "@/server/daos/settlement.dao"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import type { TimelineActivityItem } from "@/server/services/activity.service"
import styles from "./expense-list.module.css"

interface ExpenseListProps {
  expenses?: ExpenseWithDetails[]
  settlements?: SettlementWithDetails[]
  items?: TimelineActivityItem[]
  currentUserId: string
  currentUser?: ProfileSummary
  availableGroups?: ExpenseContextGroup[]
  showGroupTag?: boolean
  heading?: string
}

type ActivityFilter = "ALL" | "EXPENSES" | "SETTLEMENTS"

function CategoryIcon({ category }: { category: string }) {
  switch (category) {
    case "food":
      return <UtensilsCrossed size={18} />
    case "transport":
      return <Car size={18} />
    case "lodging":
      return <Bed size={18} />
    case "utilities":
      return <Zap size={18} />
    case "entertainment":
      return <Film size={18} />
    case "shopping":
      return <ShoppingBag size={18} />
    default:
      return <Receipt size={18} />
  }
}

export function ExpenseList({
  expenses = [],
  settlements = [],
  items: providedItems,
  currentUserId,
  currentUser,
  availableGroups = [],
  showGroupTag = false,
  heading,
}: ExpenseListProps) {
  const router = useRouter()
  const [expandedId, setExpandedId] = useState<string | null>(null)
  const [deletingId, setDeletingId] = useState<string | null>(null)
  const [filter, setFilter] = useState<ActivityFilter>("ALL")
  const [isPending, startTransition] = useTransition()
  const [awaitingRefresh, setAwaitingRefresh] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const timelineItems = useMemo<TimelineActivityItem[]>(() => {
    if (providedItems) {
      return providedItems
    }

    const merged: TimelineActivityItem[] = []

    if (filter !== "SETTLEMENTS") {
      for (const exp of expenses) {
        const sortIso =
          exp.expense_date === exp.created_at.slice(0, 10) ? exp.created_at : `${exp.expense_date}T12:00:00Z`
        merged.push({ kind: "expense", sortMs: new Date(sortIso).getTime(), expense: exp })
      }
    }

    if (filter !== "EXPENSES") {
      for (const s of settlements) {
        merged.push({ kind: "settlement", sortMs: new Date(s.settled_at).getTime(), settlement: s })
      }
    }

    return merged.sort((a, b) => b.sortMs - a.sortMs)
  }, [providedItems, expenses, settlements, filter])

  useEffect(() => {
    if (!awaitingRefresh || isPending) return
    const frameId = requestAnimationFrame(() => {
      setAwaitingRefresh(false)
      setDeletingId(null)
    })
    return () => cancelAnimationFrame(frameId)
  }, [awaitingRefresh, isPending])

  const resolvedCurrentUser: ProfileSummary = currentUser || {
    id: currentUserId,
    username: "you",
    full_name: "You",
    avatar_url: null,
    metadata: {},
  }

  const getLockedGroupForEdit = (expense: ExpenseWithDetails): ExpenseContextGroup | undefined => {
    if (!expense.group_id) return undefined
    const matched = availableGroups.find(g => g.id === expense.group_id)
    if (matched) return matched

    const memberMap = new Map<string, ProfileSummary>()
    memberMap.set(expense.paidByProfile.id, expense.paidByProfile)
    for (const s of expense.splits) {
      memberMap.set(s.profile.id, s.profile)
    }
    return {
      id: expense.group_id,
      name: expense.groupName || "Group",
      members: Array.from(memberMap.values()),
    }
  }

  const handleDelete = async (expense: ExpenseWithDetails) => {
    setError(null)
    setDeletingId(expense.id)
    try {
      const res = await deleteExpenseAction({
        expenseId: expense.id,
        groupId: expense.group_id,
      })
      if (!res.success) {
        setError(res.error || "Could not delete expense.")
        setDeletingId(null)
        return
      }

      setAwaitingRefresh(true)
      startTransition(() => {
        router.refresh()
      })
    } catch {
      setError("Failed to delete expense. Please try again.")
      setDeletingId(null)
    }
  }

  return (
    <div className={styles.wrapper}>
      {(heading || (!providedItems && settlements.length > 0)) && (
        <div className={styles.timelineHeader}>
          {heading && <h2 className={styles.timelineHeading}>{heading}</h2>}
          {!providedItems && settlements.length > 0 && (
            <div className={styles.filterGroup} role="group" aria-label="Filter activity">
              <button
                type="button"
                onClick={() => setFilter("ALL")}
                className={filter === "ALL" ? styles.filterPillActive : styles.filterPill}
              >
                All ({expenses.length + settlements.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter("EXPENSES")}
                className={filter === "EXPENSES" ? styles.filterPillActive : styles.filterPill}
              >
                Expenses ({expenses.length})
              </button>
              <button
                type="button"
                onClick={() => setFilter("SETTLEMENTS")}
                className={filter === "SETTLEMENTS" ? styles.filterPillActive : styles.filterPill}
              >
                Settlements ({settlements.length})
              </button>
            </div>
          )}
        </div>
      )}

      {error && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      <div className={styles.list}>
        {timelineItems.map(item => {
          if (item.kind === "settlement") {
            const s = item.settlement
            const isPayer = s.payer_id === currentUserId
            const isPayee = s.payee_id === currentUserId
            const payerName = isPayer ? "You" : s.payerProfile.full_name
            const payeeName = isPayee ? "You" : s.payeeProfile.full_name

            return (
              <div key={`settlement-${s.id}`} className={styles.itemCard}>
                <div className={styles.settlementRow}>
                  <div className={styles.leftCol}>
                    <div className={styles.settlementIconBox}>
                      <HandCoins size={18} />
                    </div>

                    <div className={styles.metaCol}>
                      <div className={styles.titleLine}>
                        <span className={styles.description}>
                          {payerName} paid {payeeName}
                        </span>
                        {showGroupTag && <span className={styles.contextPill}>{s.groupName || "Direct"}</span>}
                      </div>
                      <span className={styles.subline}>
                        {s.settled_at.slice(0, 10)}
                        {s.notes ? ` • ${s.notes}` : " • Payment recorded"}
                      </span>
                    </div>
                  </div>

                  <div className={styles.rightCol}>
                    <div className={styles.netCol}>
                      {isPayee ? (
                        <>
                          <span className={styles.netLabelPositive}>you received</span>
                          <span className={styles.netValPositive}>{formatCents(s.amount_cents, s.currency)}</span>
                        </>
                      ) : isPayer ? (
                        <>
                          <span className={styles.netLabelNegative}>you paid</span>
                          <span className={styles.netValNegative}>{formatCents(s.amount_cents, s.currency)}</span>
                        </>
                      ) : (
                        <>
                          <span className={styles.netLabelMuted}>settlement</span>
                          <span className={styles.netValMuted}>{formatCents(s.amount_cents, s.currency)}</span>
                        </>
                      )}
                    </div>
                  </div>
                </div>
              </div>
            )
          }

          const expense = item.expense
          const isExpanded = expandedId === expense.id
          const mySplit = expense.splits.find(s => s.user_id === currentUserId)
          const myShareCents = mySplit?.amount_owed_cents ?? 0
          const isPayer = expense.paid_by === currentUserId
          const netCents = isPayer ? expense.amount_cents - myShareCents : myShareCents > 0 ? -myShareCents : 0

          const canDelete = expense.created_by === currentUserId || expense.paid_by === currentUserId
          const isDeletingRow = deletingId === expense.id

          const payerLabel = isPayer ? "You" : expense.paidByProfile.full_name

          return (
            <div key={expense.id} className={styles.itemCard}>
              <button
                type="button"
                onClick={() => setExpandedId(isExpanded ? null : expense.id)}
                className={styles.summaryRow}
              >
                <div className={styles.leftCol}>
                  <div className={styles.iconBox}>
                    <CategoryIcon category={expense.category} />
                  </div>

                  <div className={styles.metaCol}>
                    <div className={styles.titleLine}>
                      <span className={styles.description}>{expense.description}</span>
                      {showGroupTag && <span className={styles.contextPill}>{expense.groupName || "Direct"}</span>}
                    </div>
                    <span className={styles.subline}>
                      {payerLabel} paid {formatCents(expense.amount_cents, expense.currency)} • {expense.expense_date}
                    </span>
                  </div>
                </div>

                <div className={styles.rightCol}>
                  <div className={styles.netCol}>
                    {netCents > 0 ? (
                      <>
                        <span className={styles.netLabelPositive}>you lent</span>
                        <span className={styles.netValPositive}>{formatCents(netCents, expense.currency)}</span>
                      </>
                    ) : netCents < 0 ? (
                      <>
                        <span className={styles.netLabelNegative}>you owe</span>
                        <span className={styles.netValNegative}>
                          {formatCents(Math.abs(netCents), expense.currency)}
                        </span>
                      </>
                    ) : (
                      <span className={styles.netNeutral}>settled / not involved</span>
                    )}
                  </div>
                  <span className={styles.chevron}>
                    {isExpanded ? <ChevronUp size={16} /> : <ChevronDown size={16} />}
                  </span>
                </div>
              </button>

              {isExpanded && (
                <div className={styles.detailsPanel}>
                  <div className={styles.detailsHeader}>
                    <span className={styles.splitTypeBadge}>
                      {expense.split_type === "EQUAL"
                        ? "Split equally"
                        : expense.split_type === "EXACT"
                          ? "Split by exact amounts"
                          : "Split by percentage"}
                    </span>

                    {canDelete && (
                      <div className={styles.actionButtons}>
                        <AddExpenseDialog
                          currentUser={resolvedCurrentUser}
                          lockedGroup={getLockedGroupForEdit(expense)}
                          expenseToEdit={expense}
                          trigger={
                            <Button
                              type="button"
                              variant="ghost"
                              size="sm"
                              disabled={deletingId !== null || isPending}
                              className={styles.editBtn}
                            >
                              <Pencil size={14} />
                              <span>Edit</span>
                            </Button>
                          }
                        />
                        <Button
                          type="button"
                          variant="ghost"
                          size="sm"
                          onClick={() => handleDelete(expense)}
                          isLoading={isDeletingRow}
                          disabled={deletingId !== null || isPending}
                          className={styles.deleteBtn}
                        >
                          <Trash2 size={14} />
                          <span>Delete</span>
                        </Button>
                      </div>
                    )}
                  </div>

                  <div className={styles.splitRows}>
                    {expense.splits.map(split => (
                      <div key={split.id} className={styles.splitRow}>
                        <div className={styles.splitUser}>
                          <Avatar fallbackText={split.profile.full_name} src={split.profile.avatar_url} size="sm" />
                          <span className={styles.splitUserName}>
                            {split.user_id === currentUserId ? "You" : split.profile.full_name}
                          </span>
                          {expense.split_type === "PERCENTAGE" && split.split_value !== null && (
                            <span className={styles.pctTag}>({split.split_value}%)</span>
                          )}
                        </div>
                        <span className={styles.splitOwed}>
                          owes {formatCents(split.amount_owed_cents, expense.currency)}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </div>
          )
        })}
      </div>
    </div>
  )
}
