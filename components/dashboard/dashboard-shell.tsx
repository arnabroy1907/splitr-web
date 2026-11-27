import React from "react"
import Image from "next/image"
import Link from "next/link"
import { logoutAction } from "@/actions/auth.actions"
import { ThemeToggle } from "@/components/ui/theme-toggle/theme-toggle"
import { ProfileRow } from "@/server/daos/profile.dao"
import { DashboardMobileBottomNav, DashboardSidebarNav, HeaderAccountLink, LogoutSubmitButton } from "./dashboard-nav"
import { OfflineSyncBanner } from "@/components/pwa/offline-sync-banner"
import styles from "./dashboard-shell.module.css"

interface DashboardShellProps {
  user: {
    id: string
    email?: string
  }
  profile: ProfileRow | null
  children: React.ReactNode
}

export function DashboardShell({ user, profile, children }: DashboardShellProps) {
  const displayName = profile?.full_name || user.email?.split("@")[0] || "User"
  const username = profile?.username || user.email?.split("@")[0] || "user"

  return (
    <div className={styles.shell}>
      {/* Top Header */}
      <header className={styles.topHeader}>
        <div className={styles.headerLeft}>
          <Link href="/" className={styles.brandLink}>
            <Image src="/logo.svg" alt="Splitr" width={28} height={28} priority />
            <span className={styles.brandTitle}>Splitr</span>
          </Link>
        </div>

        <div className={styles.headerRight}>
          <ThemeToggle />

          <HeaderAccountLink displayName={displayName} username={username} avatarUrl={profile?.avatar_url} />

          <form action={logoutAction}>
            <LogoutSubmitButton />
          </form>
        </div>
      </header>

      <div className={styles.bodyWrapper}>
        {/* Desktop Sidebar (>= 768px) */}
        <DashboardSidebarNav />

        {/* Center Main Content Area */}
        <main className={styles.mainContent}>
          <OfflineSyncBanner currentUserId={user.id} />
          {children}
        </main>
      </div>

      {/* Mobile Fixed Bottom Navigation (< 768px) */}
      <DashboardMobileBottomNav />
    </div>
  )
}
