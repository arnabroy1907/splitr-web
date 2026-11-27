"use client"

import React, { useEffect, useSyncExternalStore } from "react"
import { Sun, Moon } from "lucide-react"
import styles from "./theme-toggle.module.css"

const themeListeners = new Set<() => void>()

function subscribeTheme(callback: () => void) {
  themeListeners.add(callback)
  return () => {
    themeListeners.delete(callback)
  }
}

function getClientTheme(): "dark" | "light" {
  const stored = localStorage.getItem("splitr-theme")
  return stored === "light" ? "light" : "dark"
}

function getServerTheme(): "dark" | "light" {
  return "dark"
}

const emptySubscribe = () => () => {}

export function ThemeToggle() {
  const mounted = useSyncExternalStore(
    emptySubscribe,
    () => true,
    () => false,
  )
  const theme = useSyncExternalStore(subscribeTheme, getClientTheme, getServerTheme)

  useEffect(() => {
    document.documentElement.setAttribute("data-theme", theme)
  }, [theme])

  const toggleTheme = () => {
    const nextTheme = theme === "dark" ? "light" : "dark"
    localStorage.setItem("splitr-theme", nextTheme)
    document.documentElement.setAttribute("data-theme", nextTheme)
    for (const listener of themeListeners) {
      listener()
    }
  }

  // Prevent hydration mismatch
  if (!mounted) {
    return (
      <button className={styles.toggleBtn} aria-label="Toggle theme" type="button">
        <Sun size={18} />
      </button>
    )
  }

  return (
    <button
      onClick={toggleTheme}
      className={styles.toggleBtn}
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      title={`Switch to ${theme === "dark" ? "light" : "dark"} mode`}
      type="button"
    >
      {theme === "dark" ? <Sun size={18} className={styles.iconSun} /> : <Moon size={18} className={styles.iconMoon} />}
    </button>
  )
}
