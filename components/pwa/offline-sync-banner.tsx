"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import clsx from "clsx"
import { WifiOff, CloudUpload, RefreshCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button/button"
import { formatCents } from "@/lib/algorithms/split-calculator"
import { createExpenseAction } from "@/actions/expense.actions"
import {
  claimOfflineExpenseForSync,
  hasRecentlySyncedOfflineId,
  listOfflineExpenses,
  markOfflineIdSynced,
  OFFLINE_QUEUE_EVENT,
  QueuedOfflineExpense,
  removeOfflineExpense,
  updateOfflineExpenseError,
  withOfflineSyncLock,
} from "@/lib/offline/expense-queue"
import styles from "./offline-sync-banner.module.css"

interface OfflineSyncBannerProps {
  currentUserId: string
}

export function OfflineSyncBanner({ currentUserId }: OfflineSyncBannerProps) {
  const router = useRouter()
  const [isOffline, setIsOffline] = useState(false)
  const [queuedItems, setQueuedItems] = useState<QueuedOfflineExpense[]>([])
  const [isSyncing, setIsSyncing] = useState(false)
  const syncingRef = useRef(false)

  const refreshQueue = useCallback(async () => {
    const items = await listOfflineExpenses(currentUserId)
    setQueuedItems(items)
  }, [currentUserId])

  const syncAll = useCallback(async () => {
    if (syncingRef.current || (typeof navigator !== "undefined" && !navigator.onLine)) return

    syncingRef.current = true
    setIsSyncing(true)

    try {
      const syncedAny = await withOfflineSyncLock(async () => {
        const pending = await listOfflineExpenses(currentUserId)
        if (pending.length === 0) return false

        let didSync = false
        for (const item of pending) {
          if (hasRecentlySyncedOfflineId(item.id)) {
            await removeOfflineExpense(item.id)
            didSync = true
            continue
          }

          const claimed = await claimOfflineExpenseForSync(item.id)
          if (!claimed) continue

          try {
            const res = await createExpenseAction({
              ...claimed.payload,
              offlineSyncId: claimed.id,
            })
            if (res.success) {
              markOfflineIdSynced(claimed.id)
              await removeOfflineExpense(claimed.id)
              didSync = true
            } else {
              await updateOfflineExpenseError(claimed.id, res.error || "Could not sync expense.")
            }
          } catch {
            await updateOfflineExpenseError(claimed.id, "Network error while syncing.")
          }
        }
        return didSync
      })

      await refreshQueue()
      if (syncedAny) {
        router.refresh()
      }
    } finally {
      syncingRef.current = false
      setIsSyncing(false)
    }
  }, [currentUserId, refreshQueue, router])

  useEffect(() => {
    const frameId = requestAnimationFrame(() => {
      setIsOffline(typeof navigator !== "undefined" ? !navigator.onLine : false)
      void refreshQueue()
    })

    const handleOnline = () => {
      setIsOffline(false)
      void syncAll()
    }
    const handleOffline = () => {
      setIsOffline(true)
    }
    const handleQueueEvent = () => {
      void refreshQueue()
    }
    const handleSwMessage = (event: MessageEvent) => {
      if (event.data && event.data.type === "SPLITR_SYNC_EXPENSES") {
        void syncAll()
      }
    }

    window.addEventListener("online", handleOnline)
    window.addEventListener("offline", handleOffline)
    window.addEventListener(OFFLINE_QUEUE_EVENT, handleQueueEvent)
    if ("serviceWorker" in navigator) {
      navigator.serviceWorker.addEventListener("message", handleSwMessage)
    }

    return () => {
      cancelAnimationFrame(frameId)
      window.removeEventListener("online", handleOnline)
      window.removeEventListener("offline", handleOffline)
      window.removeEventListener(OFFLINE_QUEUE_EVENT, handleQueueEvent)
      if ("serviceWorker" in navigator) {
        navigator.serviceWorker.removeEventListener("message", handleSwMessage)
      }
    }
  }, [refreshQueue, syncAll])

  if (!isOffline && queuedItems.length === 0) {
    return null
  }

  return (
    <section
      className={clsx(styles.banner, isOffline ? styles.bannerOffline : styles.bannerPending)}
      role="status"
      aria-live="polite"
    >
      <div className={styles.topRow}>
        <div className={styles.statusInfo}>
          {isOffline ? (
            <WifiOff size={18} className={styles.iconOffline} aria-hidden="true" />
          ) : (
            <CloudUpload size={18} className={styles.iconPending} aria-hidden="true" />
          )}
          <div>
            <div className={styles.title}>
              {isOffline
                ? "You are offline"
                : `${queuedItems.length} offline ${queuedItems.length === 1 ? "expense" : "expenses"} ready to sync`}
            </div>
            <div className={styles.subtitle}>
              {isOffline
                ? queuedItems.length > 0
                  ? `${queuedItems.length} ${queuedItems.length === 1 ? "expense is" : "expenses are"} saved on this device and will sync automatically when you're back online.`
                  : "Any expenses you add right now will be saved on this device and synced automatically once you're back online."
                : "You're back online. Sync your saved expenses now to update balances."}
            </div>
          </div>
        </div>

        {queuedItems.length > 0 && !isOffline && (
          <div className={styles.actions}>
            <Button type="button" variant="primary" size="sm" onClick={() => void syncAll()} isLoading={isSyncing}>
              <RefreshCw size={14} />
              <span>Sync now</span>
            </Button>
          </div>
        )}
      </div>

      {queuedItems.length > 0 && (
        <div className={styles.queueList}>
          {queuedItems.map(item => (
            <div key={item.id} className={styles.queueItem}>
              <div className={styles.itemMeta}>
                <span className={styles.itemTitle}>
                  {item.payload.description} • {formatCents(item.payload.amountCents, item.payload.currency)}
                </span>
                <span className={styles.itemSub}>
                  {item.contextLabel} • {item.payload.expenseDate || item.createdAt.slice(0, 10)}
                </span>
                {item.lastError && <span className={styles.itemError}>{item.lastError}</span>}
              </div>

              <button
                type="button"
                onClick={() => void removeOfflineExpense(item.id)}
                className={styles.discardBtn}
                title={`Discard ${item.payload.description}`}
                aria-label={`Discard ${item.payload.description}`}
              >
                <Trash2 size={14} />
              </button>
            </div>
          ))}
        </div>
      )}
    </section>
  )
}
