import React from "react"
import Link from "next/link"
import { PlusCircle, ArrowUpRight, ArrowDownLeft, ArrowRight, Users, Receipt } from "lucide-react"
import { Button } from "@/components/ui/button/button"
import { Card, CardHeader, CardContent } from "@/components/ui/card/card"
import { CreateGroupDialog } from "@/components/groups/create-group-dialog"
import { AddExpenseDialog, ExpenseContextGroup } from "@/components/expenses/add-expense-dialog"
import { ExpenseList } from "@/components/expenses/expense-list"
import { ProfileRow, ProfileSummary } from "@/server/daos/profile.dao"
import type { TimelineActivityItem } from "@/server/services/activity.service"
import type { DashboardBalanceOverview } from "@/server/services/balance.service"
import { CurrencyBalanceDisplay } from "@/components/shared/currency-balance-display"
import styles from "./dashboard-view.module.css"

interface DashboardViewProps {
  currentUserId: string
  profile: ProfileRow | null
  groups: ExpenseContextGroup[]
  friends: ProfileSummary[]
  recentActivity: TimelineActivityItem[]
  balanceOverview: DashboardBalanceOverview
}

export function DashboardView({
  currentUserId,
  profile,
  groups,
  friends,
  recentActivity,
  balanceOverview,
}: DashboardViewProps) {
  const firstName = profile?.full_name?.split(" ")[0] || "there"
  const currentUserSummary: ProfileSummary = profile || {
    id: currentUserId,
    username: "user",
    full_name: "You",
    avatar_url: null,
    metadata: {},
  }

  return (
    <div className={styles.dashboard}>
      {/* Top Banner & Quick Actions */}
      <section className={styles.heroBanner}>
        <div className={styles.welcomeText}>
          <h1 className={styles.title}>Hello, {firstName}!</h1>
          <p className={styles.subtitle}>Here is your shared expense summary</p>
        </div>

        <div className={styles.heroActions}>
          <AddExpenseDialog
            currentUser={currentUserSummary}
            availableGroups={groups}
            availableFriends={friends}
            trigger={
              <Button variant="primary" size="md">
                <PlusCircle size={16} />
                <span>Add Expense</span>
              </Button>
            }
          />
          <CreateGroupDialog
            trigger={
              <Button variant="secondary" size="md">
                <Users size={16} />
                <span>Create Group</span>
              </Button>
            }
          />
        </div>
      </section>

      {/* KPI Balance Cards */}
      <section className={styles.kpiGrid}>
        <Card>
          <CardHeader>
            <span className={styles.kpiLabel}>Total Balance</span>
          </CardHeader>
          <CardContent>
            {(() => {
              const totalBalances = balanceOverview.totalBalanceByCurrency
              const primaryBalance = totalBalances[0]
              return (
                <>
                  <CurrencyBalanceDisplay
                    balances={totalBalances}
                    fallbackCurrency={balanceOverview.displayCurrency}
                    variant="kpi"
                    tone="signed"
                    maxVisiblePills={3}
                  />
                  <p className={styles.kpiHelper}>
                    {totalBalances.length === 0
                      ? "All balances settled across groups & friends"
                      : totalBalances.length > 1
                        ? `Across ${totalBalances.length} currencies`
                        : primaryBalance.amountCents > 0
                          ? "Overall, you are owed money"
                          : "Overall, you owe money"}
                  </p>
                </>
              )
            })()}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className={styles.kpiHeaderRow}>
              <span className={styles.kpiLabel}>You Are Owed</span>
              <ArrowDownLeft size={16} className={styles.positiveIcon} />
            </div>
          </CardHeader>
          <CardContent>
            <CurrencyBalanceDisplay
              balances={balanceOverview.youAreOwedByCurrency}
              fallbackCurrency={balanceOverview.displayCurrency}
              variant="kpi"
              tone="owed"
              maxVisiblePills={3}
            />
            <p className={styles.kpiHelper}>
              {balanceOverview.owedByCount} {balanceOverview.owedByCount === 1 ? "person owes you" : "people owe you"}
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <div className={styles.kpiHeaderRow}>
              <span className={styles.kpiLabel}>You Owe</span>
              <ArrowUpRight size={16} className={styles.negativeIcon} />
            </div>
          </CardHeader>
          <CardContent>
            <CurrencyBalanceDisplay
              balances={balanceOverview.youOweByCurrency}
              fallbackCurrency={balanceOverview.displayCurrency}
              variant="kpi"
              tone="owe"
              maxVisiblePills={3}
            />
            <p className={styles.kpiHelper}>
              You owe {balanceOverview.oweToCount} {balanceOverview.oweToCount === 1 ? "person" : "people"}
            </p>
          </CardContent>
        </Card>
      </section>

      {/* Recent Activity (Top 5 preview with link to /activity) */}
      <section id="activity" className={styles.activitySection}>
        <div className={styles.sectionHeaderRow}>
          <h2 className={styles.sectionTitle}>Recent Activity</h2>
          <Link href="/activity" className={styles.viewAllLink}>
            <span>View all activity</span>
            <ArrowRight size={14} />
          </Link>
        </div>

        {recentActivity.length === 0 ? (
          <Card className={styles.emptyCard}>
            <div className={styles.emptyContent}>
              <div className={styles.emptyIconCircle}>
                <Receipt size={28} className={styles.emptyIcon} />
              </div>
              <h3 className={styles.emptyTitle}>No activity yet</h3>
              <p className={styles.emptyDescription}>
                No expenses yet. Add your first bill or create a group to start splitting with friends.
              </p>
              <Link href="/groups">
                <Button variant="outline" size="sm">
                  Get started with Groups
                </Button>
              </Link>
            </div>
          </Card>
        ) : (
          <ExpenseList
            items={recentActivity}
            currentUserId={currentUserId}
            currentUser={currentUserSummary}
            availableGroups={groups}
            showGroupTag
          />
        )}
      </section>
    </div>
  )
}
