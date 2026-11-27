import React from "react"
import Image from "next/image"
import Link from "next/link"
import { ThemeToggle } from "@/components/ui/theme-toggle/theme-toggle"
import styles from "./layout.module.css"

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className={styles.authContainer}>
      <header className={styles.authHeader}>
        <div className={styles.headerInner}>
          <Link href="/" className={styles.brandLink}>
            <Image src="/logo.svg" alt="Splitr" width={28} height={28} priority />
            <span className={styles.brandName}>Splitr</span>
          </Link>
          <div className={styles.headerRight}>
            <ThemeToggle />
          </div>
        </div>
      </header>

      <main className={styles.authMain}>
        <div className={styles.authCard}>{children}</div>
      </main>

      <footer className={styles.authFooter}>
        <p>© 2026 Splitr. Shared expenses made simple.</p>
      </footer>
    </div>
  )
}
