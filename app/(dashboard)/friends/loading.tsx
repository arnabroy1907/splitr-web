import React from "react"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import styles from "@/components/ui/skeleton/page-skeletons.module.css"

export default function FriendsLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.topProgressBar} aria-hidden="true" />
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Skeleton width={120} height={30} />
          <Skeleton width={310} height={16} />
        </div>
        <Skeleton width={128} height={42} />
      </div>

      <div className={styles.grid}>
        {[1, 2, 3].map(idx => (
          <div key={idx} className={styles.card}>
            <div className={styles.rowBetween}>
              <div className={styles.rowStart}>
                <Skeleton width={40} height={40} circle />
                <div className={styles.stackSmall}>
                  <Skeleton width={125} height={16} />
                  <Skeleton width={90} height={12} />
                </div>
              </div>
              <Skeleton width={32} height={32} />
            </div>
            <Skeleton width="70%" height={12} />
            <div className={styles.rowBetween}>
              <Skeleton width={80} height={12} />
              <Skeleton width={70} height={14} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
