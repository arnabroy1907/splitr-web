import type { CreateExpenseDTO } from "@/server/dtos/expense.dto"

export interface QueuedOfflineExpense {
  id: string
  userId: string
  payload: CreateExpenseDTO
  contextLabel: string
  createdAt: string
  lastError?: string
}

export const OFFLINE_QUEUE_EVENT = "splitr:offline-queue-updated"

const DB_NAME = "splitr_offline"
const DB_VERSION = 1
const STORE_NAME = "expense_queue"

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
  await runStoreOperation("readwrite", store => store.put({ ...existing, lastError }))
  dispatchOfflineQueueUpdated()
}
