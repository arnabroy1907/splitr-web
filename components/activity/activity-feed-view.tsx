"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import Link from "next/link"
import { Receipt, HandCoins, AlertCircle, History } from "lucide-react"
import { Button } from "@/components/ui/button/button"
import { Card, CardContent } from "@/components/ui/card/card"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import { ExpenseList } from "@/components/expenses/expense-list"
import { ExpenseContextGroup } from "@/components/expenses/add-expense-dialog"
import { fetchActivityPageAction } from "@/actions/activity.actions"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import type {
  ActivityCursor,
  ActivityFilter,
  ActivityPageResult,
  TimelineActivityItem,
} from "@/server/services/activity.service"
import styles from "./activity-feed.module.css"

interface ActivityFeedViewProps {
  initialPage: ActivityPageResult
  currentUserId: string
  currentUser: ProfileSummary
  availableGroups: ExpenseContextGroup[]
}

const PAGE_SIZE = 15

function getItemKey(item: TimelineActivityItem): string {
  return item.kind === "expense" ? `expense-${item.expense.id}` : `settlement-${item.settlement.id}`
}

export function ActivityFeedView({ initialPage, currentUserId, currentUser, availableGroups }: ActivityFeedViewProps) {
  const [filter, setFilter] = useState<ActivityFilter>("ALL")
  const [items, setItems] = useState<TimelineActivityItem[]>(initialPage.items)
  const [cursor, setCursor] = useState<ActivityCursor>(initialPage.nextCursor)
  const [hasMore, setHasMore] = useState<boolean>(initialPage.hasMore)
  const [isLoadingMore, setIsLoadingMore] = useState(false)
  const [isSwitchingFilter, setIsSwitchingFilter] = useState(false)
  const [error, setError] = useState<string | null>(null)

  const inFlightRef = useRef(false)
  const prevInitialRef = useRef(initialPage)
  const sentinelRef = useRef<HTMLDivElement | null>(null)

  // Re-sync feed after router.refresh() (e.g. inline Edit or Delete expense)
  useEffect(() => {
    if (initialPage === prevInitialRef.current) return
    prevInitialRef.current = initialPage

    const frameId = requestAnimationFrame(async () => {
      if (filter === "ALL") {
        setItems(initialPage.items)
        setCursor(initialPage.nextCursor)
        setHasMore(initialPage.hasMore)
      } else {
        const res = await fetchActivityPageAction({
          filter,
          expenseOffset: 0,
          settlementOffset: 0,
          limit: PAGE_SIZE,
        })
        if (res.success && res.data) {
          setItems(res.data.items)
          setCursor(res.data.nextCursor)
          setHasMore(res.data.hasMore)
        }
      }
    })

    return () => cancelAnimationFrame(frameId)
  }, [initialPage, filter])

  const loadMore = useCallback(async () => {
    if (inFlightRef.current || !hasMore || isSwitchingFilter) return
    inFlightRef.current = true
    setIsLoadingMore(true)
    setError(null)

    try {
      const res = await fetchActivityPageAction({
        filter,
        expenseOffset: cursor.expenseOffset,
        settlementOffset: cursor.settlementOffset,
        limit: PAGE_SIZE,
      })

      if (!res.success || !res.data) {
        setError(res.error || "Could not load more activity.")
        return
      }

      const nextData = res.data
      setItems(prev => {
        const existingKeys = new Set(prev.map(getItemKey))
        const appended = nextData.items.filter(item => !existingKeys.has(getItemKey(item)))
        return [...prev, ...appended]
      })
      setCursor(nextData.nextCursor)
      setHasMore(nextData.hasMore)
    } catch {
      setError("Failed to load more activity. Please try again.")
    } finally {
      inFlightRef.current = false
      setIsLoadingMore(false)
    }
  }, [cursor, filter, hasMore, isSwitchingFilter])

  const handleFilterChange = async (nextFilter: ActivityFilter) => {
    if (nextFilter === filter || inFlightRef.current) return
    setFilter(nextFilter)
    setError(null)

    if (nextFilter === "ALL") {
      setItems(initialPage.items)
      setCursor(initialPage.nextCursor)
      setHasMore(initialPage.hasMore)
      return
    }

    inFlightRef.current = true
    setIsSwitchingFilter(true)
    try {
      const res = await fetchActivityPageAction({
        filter: nextFilter,
        expenseOffset: 0,
        settlementOffset: 0,
        limit: PAGE_SIZE,
      })

      if (!res.success || !res.data) {
        setError(res.error || "Could not filter activity.")
        return
      }

      setItems(res.data.items)
      setCursor(res.data.nextCursor)
      setHasMore(res.data.hasMore)
    } catch {
      setError("Failed to load filtered activity.")
    } finally {
      inFlightRef.current = false
      setIsSwitchingFilter(false)
    }
  }

  useEffect(() => {
    const target = sentinelRef.current
    if (!target || !hasMore || isSwitchingFilter) return

    const observer = new IntersectionObserver(
      entries => {
        if (entries[0]?.isIntersecting) {
          void loadMore()
        }
      },
      { rootMargin: "200px" },
    )

    observer.observe(target)
    return () => observer.disconnect()
  }, [hasMore, isSwitchingFilter, loadMore])

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Activity</h1>
          <p className={styles.subtitle}>
            Complete chronological history of your shared expenses and recorded settlements.
          </p>
        </div>

        <div className={styles.filterGroup} role="group" aria-label="Filter activity">
          <button
            type="button"
            onClick={() => void handleFilterChange("ALL")}
            disabled={isSwitchingFilter}
            className={filter === "ALL" ? styles.filterPillActive : styles.filterPill}
          >
            All
          </button>
          <button
            type="button"
            onClick={() => void handleFilterChange("EXPENSES")}
            disabled={isSwitchingFilter}
            className={filter === "EXPENSES" ? styles.filterPillActive : styles.filterPill}
          >
            Expenses
          </button>
          <button
            type="button"
            onClick={() => void handleFilterChange("SETTLEMENTS")}
            disabled={isSwitchingFilter}
            className={filter === "SETTLEMENTS" ? styles.filterPillActive : styles.filterPill}
          >
            Settlements
          </button>
        </div>
      </header>

      {error && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {isSwitchingFilter ? (
        <div className={styles.listSkeleton}>
          {[1, 2, 3, 4].map(idx => (
            <Skeleton key={idx} width="100%" height={72} />
          ))}
        </div>
      ) : items.length === 0 ? (
        <Card className={styles.emptyCard}>
          <CardContent className={styles.emptyContent}>
            <div className={styles.emptyIconCircle}>
              {filter === "SETTLEMENTS" ? (
                <HandCoins size={26} className={styles.emptyIcon} />
              ) : filter === "EXPENSES" ? (
                <Receipt size={26} className={styles.emptyIcon} />
              ) : (
                <History size={26} className={styles.emptyIcon} />
              )}
            </div>
            <h2 className={styles.emptyTitle}>
              {filter === "SETTLEMENTS"
                ? "No settlements recorded yet"
                : filter === "EXPENSES"
                  ? "No expenses logged yet"
                  : "No activity yet"}
            </h2>
            <p className={styles.emptyDescription}>
              {filter === "SETTLEMENTS"
                ? "Payments you record in a group or with a friend will appear here."
                : "No expenses yet. Add your first bill on the Dashboard or inside a group."}
            </p>
            <Link href="/">
              <Button variant="outline" size="sm">
                Back to Dashboard
              </Button>
            </Link>
          </CardContent>
        </Card>
      ) : (
        <>
          <ExpenseList
            items={items}
            currentUserId={currentUserId}
            currentUser={currentUser}
            availableGroups={availableGroups}
            showGroupTag
          />

          <div className={styles.loadMoreRow}>
            <div ref={sentinelRef} className={styles.sentinel} aria-hidden="true" />
            {hasMore ? (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => void loadMore()}
                isLoading={isLoadingMore}
              >
                Load more activity
              </Button>
            ) : (
              <p className={styles.endNotice}>You have reached the beginning of your activity.</p>
            )}
          </div>
        </>
      )}
    </div>
  )
}
