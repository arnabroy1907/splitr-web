import React from "react"
import clsx from "clsx"
import styles from "./skeleton.module.css"

interface SkeletonProps {
  className?: string
  width?: string | number
  height?: string | number
  circle?: boolean
}

export function Skeleton({ className, width, height, circle }: SkeletonProps) {
  return (
    <div
      className={clsx(styles.skeleton, circle && styles.circle, className)}
      style={{ width, height }}
      aria-hidden="true"
    />
  )
}
