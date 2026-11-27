import React from "react"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import styles from "@/components/ui/skeleton/page-skeletons.module.css"

export default function DashboardRouteLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.topProgressBar} aria-hidden="true" />
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Skeleton width={180} height={30} />
          <Skeleton width={250} height={16} />
        </div>
        <div className={styles.rowStart}>
          <Skeleton width={132} height={42} />
          <Skeleton width={132} height={42} />
        </div>
      </div>

      <div className={styles.grid}>
        {[1, 2, 3].map(idx => (
          <div key={idx} className={styles.card}>
            <Skeleton width={110} height={14} />
            <Skeleton width={130} height={32} />
            <Skeleton width="75%" height={12} />
          </div>
        ))}
      </div>

      <div className={styles.stackSmall}>
        <Skeleton width={150} height={22} />
      </div>

      <div className={styles.rosterList}>
        {[1, 2, 3].map(idx => (
          <div key={idx} className={styles.rosterRow}>
            <div className={styles.rowStart}>
              <Skeleton width={38} height={38} />
              <div className={styles.stackSmall}>
                <Skeleton width={155} height={16} />
                <Skeleton width={120} height={12} />
              </div>
            </div>
            <Skeleton width={70} height={20} />
          </div>
        ))}
      </div>
    </div>
  )
}
