"use client"

import { useEffect, useState } from "react"
import { useFormStatus } from "react-dom"
import Link from "next/link"
import { usePathname } from "next/navigation"
import clsx from "clsx"
import { LayoutDashboard, Users, UserCheck, History, LogOut } from "lucide-react"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import styles from "./dashboard-shell.module.css"

const NAV_ITEMS = [
  { label: "Dashboard", href: "/", icon: LayoutDashboard },
  { label: "Groups", href: "/groups", icon: Users },
  { label: "Friends", href: "/friends", icon: UserCheck },
  { label: "Activity", href: "/activity", icon: History },
] as const

function useOptimisticNav() {
  const pathname = usePathname()
  const [pendingNav, setPendingNav] = useState<{ href: string; fromPathname: string } | null>(null)

  useEffect(() => {
    if (!pendingNav) return

    if (pendingNav.fromPathname !== pathname) {
      const frameId = requestAnimationFrame(() => {
        setPendingNav(null)
      })
      return () => cancelAnimationFrame(frameId)
    }

    // Fallback cleanup if a navigation is cancelled or fails
    const timeoutId = setTimeout(() => {
      setPendingNav(null)
    }, 8000)
    return () => clearTimeout(timeoutId)
  }, [pathname, pendingNav])

  const pendingHref = pendingNav && pendingNav.fromPathname === pathname ? pendingNav.href : null
  const activePath = pendingHref || pathname

  const handleNavClick = (href: string) => {
    if (href !== pathname) {
      setPendingNav({ href, fromPathname: pathname })
    }
  }

  return { activePath, pendingHref, handleNavClick }
}

export function DashboardSidebarNav() {
  const { activePath, pendingHref, handleNavClick } = useOptimisticNav()

  return (
    <aside className={styles.desktopSidebar}>
      {pendingHref && <div className={styles.topProgressBar} aria-hidden="true" />}
      <nav className={styles.sidebarNav} aria-label="Primary Navigation">
        {NAV_ITEMS.map(item => {
          const Icon = item.icon
          const isActive = item.href === "/" ? activePath === "/" : activePath.startsWith(item.href)

          return (
            <Link
              key={item.label}
              href={item.href}
              onClick={() => handleNavClick(item.href)}
              className={clsx(styles.navItem, isActive && styles.navItemActive)}
            >
              <Icon size={18} />
              <span className={styles.navLabel}>{item.label}</span>
            </Link>
          )
        })}
      </nav>
    </aside>
  )
}

export function DashboardMobileBottomNav() {
  const { activePath, pendingHref, handleNavClick } = useOptimisticNav()

  return (
    <nav className={styles.mobileBottomNav} aria-label="Mobile Navigation">
      {pendingHref && <div className={styles.topProgressBar} aria-hidden="true" />}
      {NAV_ITEMS.map(item => {
        const Icon = item.icon
        const isActive = item.href === "/" ? activePath === "/" : activePath.startsWith(item.href)

        return (
          <Link
            key={item.label}
            href={item.href}
            onClick={() => handleNavClick(item.href)}
            className={clsx(styles.bottomNavItem, isActive && styles.bottomNavItemActive)}
          >
            <Icon size={20} />
            <span>{item.label}</span>
          </Link>
        )
      })}
    </nav>
  )
}

export function HeaderAccountLink({
  displayName,
  username,
  avatarUrl,
}: {
  displayName: string
  username: string
  avatarUrl: string | null | undefined
}) {
  const pathname = usePathname()
  const { pendingHref, handleNavClick } = useOptimisticNav()
  const isPendingProfile = pendingHref === "/profile" && pathname !== "/profile"

  return (
    <>
      {isPendingProfile && <div className={styles.topProgressBar} aria-hidden="true" />}
      <Link
        href="/profile"
        onClick={() => handleNavClick("/profile")}
        className={styles.userProfile}
        title="My Account"
      >
        <Avatar fallbackText={displayName} size="sm" src={avatarUrl} />
        <div className={styles.userInfo}>
          <span className={styles.userName}>{displayName}</span>
          <span className={styles.userHandle}>@{username}</span>
        </div>
      </Link>
    </>
  )
}

export function LogoutSubmitButton() {
  const { pending } = useFormStatus()

  return (
    <>
      {pending && <div className={styles.topProgressBar} aria-hidden="true" />}
      <Button
        variant="ghost"
        size="sm"
        type="submit"
        isLoading={pending}
        disabled={pending}
        title="Sign out"
        className={styles.logoutBtn}
      >
        <LogOut size={16} />
        <span className={styles.logoutText}>Sign out</span>
      </Button>
    </>
  )
}
