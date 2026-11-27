import React from "react"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import styles from "@/components/ui/skeleton/page-skeletons.module.css"

export default function GroupsLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.topProgressBar} aria-hidden="true" />
      <div className={styles.header}>
        <div className={styles.headerLeft}>
          <Skeleton width={120} height={30} />
          <Skeleton width={290} height={16} />
        </div>
        <Skeleton width={136} height={42} />
      </div>

      <div className={styles.grid}>
        {[1, 2, 3].map(idx => (
          <div key={idx} className={styles.card}>
            <div className={styles.rowBetween}>
              <Skeleton width={42} height={42} />
              <Skeleton width={18} height={18} />
            </div>
            <div className={styles.stackSmall}>
              <Skeleton width="60%" height={20} />
              <Skeleton width="85%" height={14} />
            </div>
            <div className={styles.rowBetween}>
              <div className={styles.rowStart}>
                <Skeleton width={28} height={28} circle />
                <Skeleton width={28} height={28} circle />
                <Skeleton width={28} height={28} circle />
              </div>
              <Skeleton width={70} height={14} />
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}
