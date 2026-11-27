import React from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { FolderPlus } from "lucide-react"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { extractPreferredCurrency } from "@/lib/constants/currencies"
import { GroupService } from "@/server/services/group.service"
import { BalanceService } from "@/server/services/balance.service"
import { Card, CardContent } from "@/components/ui/card/card"
import { CreateGroupDialog } from "@/components/groups/create-group-dialog"
import { GroupCardGrid } from "@/components/groups/group-card-grid"
import styles from "./groups.module.css"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Groups" }

export default async function GroupsPage() {
  const { supabase, authData } = await getRequestAuthContext()
  const user = authData?.user

  if (!user) {
    redirect("/login")
  }

  const preferredCurrency = extractPreferredCurrency(authData?.profile?.metadata)
  const [groups, ledgers] = await Promise.all([
    GroupService.listUserGroups(supabase, user.id),
    BalanceService.fetchDashboardLedgers(supabase),
  ])
  const balanceOverview = BalanceService.computeDashboardOverviewFromLedgers(
    user.id,
    groups,
    ledgers.rawExpenses,
    ledgers.rawSettlements,
    preferredCurrency,
  )

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Groups</h1>
          <p className={styles.subtitle}>Organize shared trips, households, and ongoing bills with friends.</p>
        </div>

        <CreateGroupDialog />
      </header>

      {groups.length === 0 ? (
        <Card className={styles.emptyCard}>
          <CardContent className={styles.emptyContent}>
            <div className={styles.emptyIconCircle}>
              <FolderPlus size={28} className={styles.emptyIcon} />
            </div>
            <h2 className={styles.emptyTitle}>No groups yet</h2>
            <p className={styles.emptyDescription}>
              Create your first group for a trip, dinner, or apartment to start inviting members and splitting expenses.
            </p>
            <CreateGroupDialog />
          </CardContent>
        </Card>
      ) : (
        <GroupCardGrid groups={groups} groupBalancesByGroupId={balanceOverview.groupBalancesByGroupId} />
      )}
    </div>
  )
}
