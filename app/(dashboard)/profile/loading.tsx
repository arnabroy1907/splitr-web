import React from "react"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import styles from "@/components/ui/skeleton/page-skeletons.module.css"

export default function ProfileLoading() {
  return (
    <div className={styles.page}>
      <div className={styles.topProgressBar} aria-hidden="true" />
      <div className={styles.headerLeft}>
        <Skeleton width={160} height={30} />
        <Skeleton width={300} height={16} />
      </div>

      <div className={styles.card}>
        <div className={styles.rowBetween}>
          <div className={styles.rowStart}>
            <Skeleton width={52} height={52} circle />
            <div className={styles.stackSmall}>
              <Skeleton width={160} height={20} />
              <Skeleton width={220} height={14} />
            </div>
          </div>
          <Skeleton width={150} height={28} />
        </div>
      </div>

      <div className={styles.grid}>
        <div className={styles.card}>
          <Skeleton width={140} height={20} />
          <Skeleton width="100%" height={42} />
          <Skeleton width="100%" height={42} />
          <Skeleton width="100%" height={76} />
        </div>
        <div className={styles.card}>
          <Skeleton width={110} height={20} />
          <Skeleton width="100%" height={42} />
          <Skeleton width="100%" height={42} />
          <Skeleton width="100%" height={42} />
        </div>
      </div>
    </div>
  )
}
