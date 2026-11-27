import React from "react"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import styles from "@/components/ui/skeleton/page-skeletons.module.css"

export default function GroupDetailLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.topProgressBar} aria-hidden="true" />
      <Skeleton width={115} height={18} />

      <div className={styles.card}>
        <div className={styles.header}>
          <div className={styles.rowStart}>
            <Skeleton width={48} height={48} />
            <div className={styles.stackSmall}>
              <Skeleton width={190} height={26} />
              <Skeleton width={240} height={14} />
              <div className={styles.rowStart}>
                <Skeleton width={28} height={28} circle />
                <Skeleton width={28} height={28} circle />
                <Skeleton width={28} height={28} circle />
              </div>
            </div>
          </div>
          <div className={styles.rowStart}>
            <Skeleton width={132} height={42} />
            <Skeleton width={116} height={42} />
          </div>
        </div>
      </div>

      <div className={styles.tabsRow}>
        <Skeleton width={118} height={38} />
        <Skeleton width={118} height={38} />
        <Skeleton width={118} height={38} />
      </div>

      <div className={styles.rosterList}>
        {[1, 2, 3].map(idx => (
          <div key={idx} className={styles.rosterRow}>
            <div className={styles.rowStart}>
              <Skeleton width={38} height={38} circle />
              <div className={styles.stackSmall}>
                <Skeleton width={140} height={16} />
                <Skeleton width={100} height={12} />
              </div>
            </div>
            <Skeleton width={82} height={32} />
          </div>
        ))}
      </div>
    </div>
  )
}
