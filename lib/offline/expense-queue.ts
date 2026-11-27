import type { CreateExpenseDTO } from "@/server/dtos/expense.dto"

export interface QueuedOfflineExpense {
  id: string
  userId: string
  payload: CreateExpenseDTO
  contextLabel: string
  createdAt: string
  lastError?: string
  syncStartedAt?: string
}

export const OFFLINE_QUEUE_EVENT = "splitr:offline-queue-updated"

const DB_NAME = "splitr_offline"
const DB_VERSION = 1
const STORE_NAME = "expense_queue"
const SYNC_LEASE_STORAGE_KEY = "splitr_offline_sync_lease_v1"
const SYNCED_IDS_STORAGE_KEY = "splitr_synced_offline_ids_v1"
const SYNC_LEASE_TTL_MS = 45_000
const MAX_RECENT_SYNCED_IDS = 50

function hasIndexedDb(): boolean {
  return typeof window !== "undefined" && "indexedDB" in window
}

export function dispatchOfflineQueueUpdated(): void {
  if (typeof window !== "undefined") {
    window.dispatchEvent(new CustomEvent(OFFLINE_QUEUE_EVENT))
  }
}

function openOfflineDb(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (!hasIndexedDb()) {
      reject(new Error("IndexedDB unavailable"))
      return
    }
    const request = window.indexedDB.open(DB_NAME, DB_VERSION)
    request.onupgradeneeded = () => {
      const db = request.result
      if (!db.objectStoreNames.contains(STORE_NAME)) {
        const store = db.createObjectStore(STORE_NAME, { keyPath: "id" })
        store.createIndex("by_user", "userId", { unique: false })
      }
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error || new Error("Failed to open IndexedDB"))
  })
}

async function runStoreOperation<T>(
  mode: IDBTransactionMode,
  executor: (store: IDBObjectStore) => IDBRequest<T>,
): Promise<T> {
  const db = await openOfflineDb()
  try {
    return await new Promise<T>((resolve, reject) => {
      const tx = db.transaction(STORE_NAME, mode)
      const store = tx.objectStore(STORE_NAME)
      const request = executor(store)
      request.onsuccess = () => resolve(request.result)
      request.onerror = () => reject(request.error || new Error("IndexedDB request failed"))
    })
  } finally {
    db.close()
  }
}

function generateQueueId(): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return crypto.randomUUID()
  }
  return `offline-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`
}

export async function enqueueOfflineExpense(input: {
  userId: string
  payload: CreateExpenseDTO
  contextLabel: string
}): Promise<QueuedOfflineExpense> {
  const entry: QueuedOfflineExpense = {
    id: generateQueueId(),
    userId: input.userId,
    payload: input.payload,
    contextLabel: input.contextLabel,
    createdAt: new Date().toISOString(),
  }
  await runStoreOperation("readwrite", store => store.put(entry))
  dispatchOfflineQueueUpdated()
  return entry
}

export async function listOfflineExpenses(userId: string): Promise<QueuedOfflineExpense[]> {
  if (!hasIndexedDb() || !userId) return []
  try {
    const items = await runStoreOperation<QueuedOfflineExpense[]>("readonly", store =>
      store.index("by_user").getAll(IDBKeyRange.only(userId)),
    )
    return (items || []).sort((a, b) => a.createdAt.localeCompare(b.createdAt))
  } catch {
    return []
  }
}

export async function removeOfflineExpense(id: string): Promise<void> {
  if (!hasIndexedDb()) return
  await runStoreOperation("readwrite", store => store.delete(id))
  dispatchOfflineQueueUpdated()
}

export async function updateOfflineExpenseError(id: string, lastError: string): Promise<void> {
  if (!hasIndexedDb()) return
  const existing = await runStoreOperation<QueuedOfflineExpense | undefined>("readonly", store => store.get(id))
  if (!existing) return
  await runStoreOperation("readwrite", store =>
    store.put({
      ...existing,
      lastError,
      syncStartedAt: undefined,
    }),
  )
  dispatchOfflineQueueUpdated()
}

export async function claimOfflineExpenseForSync(id: string): Promise<QueuedOfflineExpense | null> {
  if (!hasIndexedDb()) return null
  const existing = await runStoreOperation<QueuedOfflineExpense | undefined>("readonly", store => store.get(id))
  if (!existing) return null

  const now = Date.now()
  if (existing.syncStartedAt) {
    const startedMs = Date.parse(existing.syncStartedAt)
    if (Number.isFinite(startedMs) && now - startedMs < SYNC_LEASE_TTL_MS) {
      return null
    }
  }

  const claimed: QueuedOfflineExpense = {
    ...existing,
    syncStartedAt: new Date(now).toISOString(),
  }
  await runStoreOperation("readwrite", store => store.put(claimed))
  return claimed
}

export function hasRecentlySyncedOfflineId(id: string): boolean {
  if (typeof window === "undefined") return false
  try {
    const raw = window.localStorage.getItem(SYNCED_IDS_STORAGE_KEY)
    if (!raw) return false
    const list = JSON.parse(raw) as unknown
    return Array.isArray(list) && list.includes(id)
  } catch {
    return false
  }
}

export function markOfflineIdSynced(id: string): void {
  if (typeof window === "undefined") return
  try {
    const raw = window.localStorage.getItem(SYNCED_IDS_STORAGE_KEY)
    const parsed = raw ? (JSON.parse(raw) as unknown) : []
    const existing = Array.isArray(parsed) ? parsed.filter((x): x is string => typeof x === "string") : []
    if (existing.includes(id)) return
    const next = [...existing.slice(-(MAX_RECENT_SYNCED_IDS - 1)), id]
    window.localStorage.setItem(SYNCED_IDS_STORAGE_KEY, JSON.stringify(next))
  } catch {
    // Ignore storage quota errors
  }
}

async function runWithLocalStorageLease<T>(task: () => Promise<T>): Promise<T | undefined> {
  if (typeof window === "undefined") return undefined
  const ownerId = generateQueueId()
  const now = Date.now()

  try {
    const raw = window.localStorage.getItem(SYNC_LEASE_STORAGE_KEY)
    if (raw) {
      const parsed = JSON.parse(raw) as { ownerId?: string; expiresAt?: number }
      if (parsed.expiresAt && parsed.expiresAt > now) {
        return undefined
      }
    }
    window.localStorage.setItem(SYNC_LEASE_STORAGE_KEY, JSON.stringify({ ownerId, expiresAt: now + SYNC_LEASE_TTL_MS }))
    const confirmedRaw = window.localStorage.getItem(SYNC_LEASE_STORAGE_KEY)
    const confirmed = confirmedRaw ? (JSON.parse(confirmedRaw) as { ownerId?: string }) : null
    if (confirmed?.ownerId !== ownerId) {
      return undefined
    }
  } catch {
    // Fallback if localStorage is blocked
  }

  try {
    return await task()
  } finally {
    try {
      const currentRaw = window.localStorage.getItem(SYNC_LEASE_STORAGE_KEY)
      const current = currentRaw ? (JSON.parse(currentRaw) as { ownerId?: string }) : null
      if (current?.ownerId === ownerId) {
        window.localStorage.removeItem(SYNC_LEASE_STORAGE_KEY)
      }
    } catch {
      // Ignore cleanup failures
    }
  }
}

/**
 * Serializes offline sync runs across tabs, windows, online events, and Service Worker syncs.
 */
export async function withOfflineSyncLock<T>(task: () => Promise<T>): Promise<T | undefined> {
  if (typeof navigator !== "undefined" && navigator.locks && typeof navigator.locks.request === "function") {
    return navigator.locks.request("splitr_offline_sync", { ifAvailable: true }, async lock => {
      if (!lock) return undefined
      return runWithLocalStorageLease(task)
    })
  }
  return runWithLocalStorageLease(task)
}
