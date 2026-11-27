"use client"

import React, { useEffect, useState } from "react"
import Image from "next/image"
import Link from "next/link"
import clsx from "clsx"
import { Button } from "@/components/ui/button/button"
import { ThemeToggle } from "@/components/ui/theme-toggle/theme-toggle"
import styles from "./landing-navbar.module.css"

export function LandingNavbar() {
  const [isScrolled, setIsScrolled] = useState(false)

  useEffect(() => {
    const handleScroll = () => {
      if (window.scrollY > 20) {
        setIsScrolled(true)
      } else {
        setIsScrolled(false)
      }
    }

    window.addEventListener("scroll", handleScroll, { passive: true })
    // Check initial position on mount
    handleScroll()

    return () => window.removeEventListener("scroll", handleScroll)
  }, [])

  return (
    <header className={clsx(styles.navbarWrapper, isScrolled && styles.navbarScrolled)}>
      <div className={styles.navbarInner}>
        <Link href="/" className={styles.logoRow}>
          <Image src="/logo.svg" alt="Splitr" width={28} height={28} priority />
          <span className={styles.brandTitle}>Splitr</span>
        </Link>

        <div className={styles.navActions}>
          <ThemeToggle />
          <Link href="/login">
            <Button variant="ghost" size="sm">
              Sign In
            </Button>
          </Link>
          <Link href="/register">
            <Button variant="primary" size="sm">
              Get Started
            </Button>
          </Link>
        </div>
      </div>
    </header>
  )
}
