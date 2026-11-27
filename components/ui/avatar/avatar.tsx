"use client"

import React from "react"
import * as AvatarPrimitive from "@radix-ui/react-avatar"
import clsx from "clsx"
import styles from "./avatar.module.css"

export interface AvatarProps {
  src?: string | null
  alt?: string
  fallbackText?: string
  size?: "sm" | "md" | "lg" | "xl"
  className?: string
}

export function Avatar({ src, alt = "User avatar", fallbackText = "?", size = "md", className }: AvatarProps) {
  // Extract initials if given full name (e.g. "Arnab Roy" -> "AR")
  const initials =
    fallbackText
      .split(" ")
      .map(word => word[0])
      .filter(Boolean)
      .slice(0, 2)
      .join("")
      .toUpperCase() || "?"

  return (
    <AvatarPrimitive.Root className={clsx(styles.root, styles[size], className)}>
      {src && <AvatarPrimitive.Image src={src} alt={alt} className={styles.image} />}
      <AvatarPrimitive.Fallback className={styles.fallback}>{initials}</AvatarPrimitive.Fallback>
    </AvatarPrimitive.Root>
  )
}
