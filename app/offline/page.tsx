"use client"

import { useEffect, useState } from "react"
import Link from "next/link"
import { WifiOff, RefreshCw, LayoutDashboard, CloudUpload } from "lucide-react"

const OFFLINE_STYLES = `
  html:has(.splitr-offline-shell),
  body:has(.splitr-offline-shell) {
    margin: 0 !important;
    padding: 0 !important;
    background-color: #0e0e10 !important;
  }

  html[data-theme="light"]:has(.splitr-offline-shell),
  html[data-theme="light"] body:has(.splitr-offline-shell) {
    background-color: #f8f9fa !important;
  }

  .splitr-offline-shell {
    --off-bg: #0e0e10;
    --off-surface: #141416;
    --off-raised: #1a1a1e;
    --off-border: #26262b;
    --off-fg: #f3f3f6;
    --off-muted: #9a9aa4;
    --off-primary: #10b981;
    --off-primary-hover: #059669;
    --off-primary-fg: #04120d;
    --off-warn-bg: rgba(245, 158, 11, 0.14);
    --off-warn-border: rgba(245, 158, 11, 0.35);
    --off-warn-fg: #fbbf24;
    --off-queue-bg: rgba(16, 185, 129, 0.12);
    --off-queue-border: rgba(16, 185, 129, 0.3);

    position: fixed;
    inset: 0;
    z-index: 50;
    overflow-y: auto;
    min-height: 100dvh;
    width: 100%;
    margin: 0;
    padding: 24px 16px;
    box-sizing: border-box;
    display: flex;
    align-items: center;
    justify-content: center;
    background: radial-gradient(circle at 50% 0%, rgba(16, 185, 129, 0.08) 0%, transparent 55%), var(--off-bg);
    color: var(--off-fg);
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
  }

  [data-theme="light"] .splitr-offline-shell {
    --off-bg: #f8f9fa;
    --off-surface: #ffffff;
    --off-raised: #f3f4f6;
    --off-border: #e5e7eb;
    --off-fg: #111827;
    --off-muted: #4b5563;
    --off-primary: #059669;
    --off-primary-hover: #047857;
    --off-primary-fg: #ffffff;
    --off-warn-bg: rgba(217, 119, 6, 0.1);
    --off-warn-border: rgba(217, 119, 6, 0.3);
    --off-warn-fg: #d97706;
    --off-queue-bg: rgba(5, 150, 105, 0.1);
    --off-queue-border: rgba(5, 150, 105, 0.28);
  }

  .splitr-offline-card {
    width: 100%;
    max-width: 440px;
    padding: 32px 24px;
    border-radius: 18px;
    background-color: var(--off-surface);
    border: 1px solid var(--off-border);
    box-shadow: 0 20px 45px rgba(0, 0, 0, 0.45);
    display: flex;
    flex-direction: column;
    align-items: center;
    text-align: center;
    gap: 16px;
    box-sizing: border-box;
  }

  .splitr-offline-brand {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    font-size: 16px;
    font-weight: 800;
    letter-spacing: -0.3px;
    color: var(--off-fg);
  }

  .splitr-offline-icon {
    width: 60px;
    height: 60px;
    border-radius: 9999px;
    background-color: var(--off-warn-bg);
    border: 1px solid var(--off-warn-border);
    color: var(--off-warn-fg);
    display: flex;
    align-items: center;
    justify-content: center;
    margin-top: 4px;
  }

  .splitr-offline-title {
    margin: 0;
    font-size: 24px;
    font-weight: 800;
    letter-spacing: -0.5px;
    color: var(--off-fg);
  }

  .splitr-offline-desc {
    margin: 0;
    font-size: 14px;
    line-height: 1.6;
    color: var(--off-muted);
    max-width: 360px;
  }

  .splitr-offline-queue-pill {
    display: inline-flex;
    align-items: center;
    gap: 8px;
    padding: 8px 14px;
    border-radius: 9999px;
    background-color: var(--off-queue-bg);
    border: 1px solid var(--off-queue-border);
    color: var(--off-primary);
    font-size: 13px;
    font-weight: 600;
  }

  .splitr-offline-actions {
    width: 100%;
    display: flex;
    align-items: center;
    justify-content: center;
    gap: 10px;
    flex-wrap: wrap;
    margin-top: 6px;
  }

  .splitr-offline-btn-primary,
  .splitr-offline-btn-secondary {
    display: inline-flex;
    align-items: center;
    justify-content: center;
    gap: 8px;
    height: 42px;
    padding: 0 18px;
    border-radius: 10px;
    font-size: 14px;
    font-weight: 700;
    font-family: inherit;
    text-decoration: none;
    cursor: pointer;
    border: 1px solid transparent;
    transition: opacity 150ms ease, background-color 150ms ease;
    box-sizing: border-box;
  }

  .splitr-offline-btn-primary {
    background-color: var(--off-primary);
    color: var(--off-primary-fg);
  }

  .splitr-offline-btn-primary:hover {
    background-color: var(--off-primary-hover);
  }

  .splitr-offline-btn-secondary {
    background-color: var(--off-raised);
    border-color: var(--off-border);
    color: var(--off-fg);
  }

  .splitr-offline-btn-secondary:hover {
    opacity: 0.9;
  }

  @media (max-width: 440px) {
    .splitr-offline-card {
      padding: 28px 18px;
    }

    .splitr-offline-actions {
      flex-direction: column;
    }

    .splitr-offline-btn-primary,
    .splitr-offline-btn-secondary {
      width: 100%;
    }
  }
`

export default function OfflinePage() {
  const [queuedCount, setQueuedCount] = useState(0)
  const [isBackOnline, setIsBackOnline] = useState(false)

  useEffect(() => {
    if (typeof window === "undefined") return

    // Read any queued offline expenses across IndexedDB
    if ("indexedDB" in window) {
      try {
        const req = window.indexedDB.open("splitr_offline", 1)
        req.onupgradeneeded = () => {
          const db = req.result
          if (!db.objectStoreNames.contains("expense_queue")) {
            const store = db.createObjectStore("expense_queue", { keyPath: "id" })
            store.createIndex("by_user", "userId", { unique: false })
          }
        }
        req.onsuccess = () => {
          const db = req.result
          try {
            const tx = db.transaction("expense_queue", "readonly")
            const countReq = tx.objectStore("expense_queue").count()
            countReq.onsuccess = () => setQueuedCount(countReq.result || 0)
            tx.oncomplete = () => db.close()
          } catch {
            db.close()
          }
        }
      } catch {
        // Ignore IDB access errors
      }
    }

    const handleOnline = () => {
      setIsBackOnline(true)
      window.location.reload()
    }
    window.addEventListener("online", handleOnline)
    return () => window.removeEventListener("online", handleOnline)
  }, [])

  return (
    <>
      <style>{OFFLINE_STYLES}</style>
      <main className="splitr-offline-shell">
        <section className="splitr-offline-card">
          <div className="splitr-offline-brand">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img src="/logo.svg" alt="Splitr" width={24} height={24} />
            <span>Splitr</span>
          </div>

          <div className="splitr-offline-icon" aria-hidden="true">
            <WifiOff size={26} />
          </div>

          <h1 className="splitr-offline-title">{isBackOnline ? "Reconnecting..." : "You're offline"}</h1>

          <p className="splitr-offline-desc">
            You&apos;re not connected to the internet right now. Your account stays signed in, and any expenses added
            offline are saved safely on this device until you&apos;re back online.
          </p>

          {queuedCount > 0 && (
            <div className="splitr-offline-queue-pill" role="status">
              <CloudUpload size={15} aria-hidden="true" />
              <span>
                {queuedCount} {queuedCount === 1 ? "expense" : "expenses"} saved offline
              </span>
            </div>
          )}

          <div className="splitr-offline-actions">
            <a
              href=""
              className="splitr-offline-btn-primary"
              onClick={e => {
                e.preventDefault()
                window.location.reload()
              }}
            >
              <RefreshCw size={15} aria-hidden="true" />
              <span>Retry connection</span>
            </a>
            <Link href="/" className="splitr-offline-btn-secondary">
              <LayoutDashboard size={15} aria-hidden="true" />
              <span>Go to Dashboard</span>
            </Link>
          </div>
        </section>
      </main>
    </>
  )
}
