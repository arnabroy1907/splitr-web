"use client"

import React, { useCallback, useEffect, useRef } from "react"
import { usePathname, useRouter } from "next/navigation"
import { TOKEN_REFRESH_BUFFER_SECONDS } from "@/lib/auth/tokens"

interface SessionResponse {
  authenticated: boolean
  expiresAt: number | null
}

/**
 * Monitors client-side auth state and schedules proactive silent token refreshes
 * (access_token + refresh_token rotation + id_token renewal) before expiry.
 */
export function AuthSessionProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter()
  const pathname = usePathname()
  const refreshTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const expiresAtRef = useRef<number | null>(null)
  const isRefreshingRef = useRef(false)
  const inFlightSessionCheckRef = useRef<Promise<void> | null>(null)
  const lastSessionCheckRef = useRef<{ pathname: string; checkedAt: number }>({ pathname: "", checkedAt: 0 })
  const executeSilentRefreshRef = useRef<() => Promise<void>>(async () => {})
  const subscriptionRef = useRef<{ unsubscribe: () => void } | null>(null)
  const isSubscribedRef = useRef(false)

  const clearRefreshTimer = useCallback(() => {
    if (refreshTimerRef.current) {
      clearTimeout(refreshTimerRef.current)
      refreshTimerRef.current = null
    }
  }, [])

  const scheduleNextRefresh = useCallback(
    (expiresAtSeconds: number | null) => {
      clearRefreshTimer()
      expiresAtRef.current = expiresAtSeconds

      if (!expiresAtSeconds) return

      const nowSeconds = Math.floor(Date.now() / 1000)
      const delaySeconds = Math.max(5, expiresAtSeconds - nowSeconds - TOKEN_REFRESH_BUFFER_SECONDS)

      refreshTimerRef.current = setTimeout(() => {
        void executeSilentRefreshRef.current()
      }, delaySeconds * 1000)
    },
    [clearRefreshTimer],
  )

  const executeSilentRefresh = useCallback(async () => {
    if (isRefreshingRef.current) return
    isRefreshingRef.current = true

    try {
      const res = await fetch("/api/auth/refresh", {
        method: "POST",
        credentials: "same-origin",
      })

      if (res.status === 401) {
        clearRefreshTimer()
        expiresAtRef.current = null
        router.refresh()
        return
      }

      if (res.ok) {
        const data = (await res.json()) as SessionResponse
        if (data.authenticated && data.expiresAt) {
          scheduleNextRefresh(data.expiresAt)
        }
      }
    } catch {
      // Transient network errors will be retried on next focus or navigation
    } finally {
      isRefreshingRef.current = false
    }
  }, [clearRefreshTimer, router, scheduleNextRefresh])

  useEffect(() => {
    executeSilentRefreshRef.current = executeSilentRefresh
  }, [executeSilentRefresh])

  const ensureAuthSubscription = useCallback(async () => {
    if (isSubscribedRef.current) return
    isSubscribedRef.current = true
    try {
      const { createClient } = await import("@/lib/supabase/client")
      const supabase = createClient()
      const {
        data: { subscription },
      } = supabase.auth.onAuthStateChange((event, session) => {
        if (event === "SIGNED_IN" || event === "TOKEN_REFRESHED") {
          if (session?.expires_at) {
            scheduleNextRefresh(session.expires_at)
          }
        } else if (event === "SIGNED_OUT") {
          clearRefreshTimer()
          expiresAtRef.current = null
          isSubscribedRef.current = false
          router.refresh()
        }
      })
      subscriptionRef.current = subscription
    } catch {
      isSubscribedRef.current = false
    }
  }, [clearRefreshTimer, router, scheduleNextRefresh])

  const checkAndScheduleSession = useCallback(
    async (force = false) => {
      if (inFlightSessionCheckRef.current) {
        return inFlightSessionCheckRef.current
      }

      const nowSeconds = Math.floor(Date.now() / 1000)
      const nowMs = Date.now()

      if (!force) {
        // Deduplicate rapid back-to-back calls on the same route (e.g. React StrictMode double-mount)
        if (lastSessionCheckRef.current.pathname === pathname && nowMs - lastSessionCheckRef.current.checkedAt < 2500) {
          return
        }
        // Skip redundant network check on tab navigation if a healthy expiry timer is already active
        if (expiresAtRef.current && expiresAtRef.current - nowSeconds > TOKEN_REFRESH_BUFFER_SECONDS + 30) {
          return
        }
      }

      lastSessionCheckRef.current = { pathname, checkedAt: nowMs }

      const run = (async () => {
        try {
          const res = await fetch("/api/auth/session", {
            method: "GET",
            credentials: "same-origin",
          })
          if (!res.ok) return

          const data = (await res.json()) as SessionResponse
          if (data.authenticated && data.expiresAt) {
            void ensureAuthSubscription()
            const currentSeconds = Math.floor(Date.now() / 1000)
            if (data.expiresAt - currentSeconds <= TOKEN_REFRESH_BUFFER_SECONDS) {
              await executeSilentRefresh()
            } else {
              scheduleNextRefresh(data.expiresAt)
            }
          } else {
            clearRefreshTimer()
            expiresAtRef.current = null
          }
        } catch {
          // Ignore transient errors
        } finally {
          inFlightSessionCheckRef.current = null
        }
      })()

      inFlightSessionCheckRef.current = run
      return run
    },
    [clearRefreshTimer, ensureAuthSubscription, executeSilentRefresh, pathname, scheduleNextRefresh],
  )

  useEffect(() => {
    // When tab becomes visible after sleeping, verify/refresh if expiring soon
    const handleVisibilityChange = () => {
      if (document.visibilityState === "visible" && expiresAtRef.current) {
        const nowSeconds = Math.floor(Date.now() / 1000)
        if (expiresAtRef.current - nowSeconds <= TOKEN_REFRESH_BUFFER_SECONDS) {
          void executeSilentRefresh()
        }
      }
    }

    document.addEventListener("visibilitychange", handleVisibilityChange)

    return () => {
      clearRefreshTimer()
      subscriptionRef.current?.unsubscribe()
      subscriptionRef.current = null
      isSubscribedRef.current = false
      document.removeEventListener("visibilitychange", handleVisibilityChange)
    }
  }, [clearRefreshTimer, executeSilentRefresh])

  // Check current session TTL on initial mount and sync only when unscheduled or auth transitions happen
  useEffect(() => {
    void checkAndScheduleSession()
  }, [pathname, checkAndScheduleSession])

  return <>{children}</>
}
