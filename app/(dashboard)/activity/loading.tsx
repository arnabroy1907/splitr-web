import React from "react"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import styles from "@/components/ui/skeleton/page-skeletons.module.css"

export default function ActivityLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.topProgressBar} aria-hidden="true" />
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Skeleton width={130} height={30} />
          <Skeleton width={320} height={16} />
        </div>
        <div className={styles.rowStart}>
          <Skeleton width={56} height={30} />
          <Skeleton width={82} height={30} />
          <Skeleton width={96} height={30} />
        </div>
      </div>

      <div className={styles.rosterList}>
        {[1, 2, 3, 4, 5].map(idx => (
          <div key={idx} className={styles.rosterRow}>
            <div className={styles.rowStart}>
              <Skeleton width={38} height={38} />
              <div className={styles.stackSmall}>
                <Skeleton width={175} height={16} />
                <Skeleton width={130} height={12} />
              </div>
            </div>
            <Skeleton width={76} height={20} />
          </div>
        ))}
      </div>
    </div>
  )
}
