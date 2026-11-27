"use client"

import React, { useCallback, useEffect, useRef, useState } from "react"
import { useRouter } from "next/navigation"
import clsx from "clsx"
import { WifiOff, CloudUpload, RefreshCw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button/button"
import { formatCents } from "@/lib/algorithms/split-calculator"
import { createExpenseAction } from "@/actions/expense.actions"
import {
  listOfflineExpenses,
  OFFLINE_QUEUE_EVENT,
  QueuedOfflineExpense,
  removeOfflineExpense,
  updateOfflineExpenseError,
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
    const pending = await listOfflineExpenses(currentUserId)
    if (pending.length === 0) return

    syncingRef.current = true
    setIsSyncing(true)
    let syncedAny = false

    try {
      for (const item of pending) {
        try {
          const res = await createExpenseAction(item.payload)
          if (res.success) {
            await removeOfflineExpense(item.id)
            syncedAny = true
          } else {
            await updateOfflineExpenseError(item.id, res.error || "Could not sync expense.")
          }
        } catch {
          await updateOfflineExpenseError(item.id, "Network error while syncing.")
        }
      }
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
                : `${queuedItems.length} offline ${queuedItems.length === 1 ? "expense" : "expenses"} queued`}
            </div>
            <div className={styles.subtitle}>
              {isOffline
                ? queuedItems.length > 0
                  ? `${queuedItems.length} draft ${queuedItems.length === 1 ? "is" : "are"} queued locally and will sync automatically when you reconnect.`
                  : "Expenses saved right now will be queued in IndexedDB and synced automatically when connectivity returns."
                : "Connection restored. Sync your queued drafts to update balances."}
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
