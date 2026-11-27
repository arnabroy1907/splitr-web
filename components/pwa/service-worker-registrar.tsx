"use client"

import { useEffect } from "react"

interface SyncManagerLike {
  register: (tag: string) => Promise<void>
}

interface ServiceWorkerRegistrationWithSync extends ServiceWorkerRegistration {
  sync?: SyncManagerLike
}

export async function requestExpenseBackgroundSync(): Promise<void> {
  if (typeof window === "undefined" || !("serviceWorker" in navigator)) return
  try {
    const registration = (await navigator.serviceWorker.ready) as ServiceWorkerRegistrationWithSync
    if (registration.sync) {
      await registration.sync.register("sync-offline-expenses")
    }
  } catch {
    // Background Sync is optional; window "online" event also flushes the queue
  }
}

export function ServiceWorkerRegistrar() {
  useEffect(() => {
    if (typeof window === "undefined" || !("serviceWorker" in navigator)) return

    const registerSw = async () => {
      try {
        await navigator.serviceWorker.register("/sw.js", {
          scope: "/",
          updateViaCache: "none",
        })
      } catch {
        // Non-fatal in unsupported private tabs or older environments
      }
    }

    if (document.readyState === "complete") {
      void registerSw()
      return
    }

    const onLoad = () => {
      void registerSw()
    }
    window.addEventListener("load", onLoad, { once: true })
    return () => window.removeEventListener("load", onLoad)
  }, [])

  return null
}
