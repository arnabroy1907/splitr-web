import React from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Users, ChevronRight, FolderPlus } from "lucide-react"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { GroupService } from "@/server/services/group.service"
import { BalanceService } from "@/server/services/balance.service"
import { formatCents } from "@/lib/algorithms/split-calculator"
import { Card, CardContent } from "@/components/ui/card/card"
import { Avatar } from "@/components/ui/avatar/avatar"
import { CreateGroupDialog } from "@/components/groups/create-group-dialog"
import styles from "./groups.module.css"

export const dynamic = "force-dynamic"

export default async function GroupsPage() {
  const { supabase, authData } = await getRequestAuthContext()
  const user = authData?.user

  if (!user) {
    redirect("/login")
  }

  const [groups, ledgers] = await Promise.all([
    GroupService.listUserGroups(supabase, user.id),
    BalanceService.fetchDashboardLedgers(supabase),
  ])
  const balanceOverview = BalanceService.computeDashboardOverviewFromLedgers(
    user.id,
    groups,
    ledgers.rawExpenses,
    ledgers.rawSettlements,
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
        <div className={styles.grid}>
          {groups.map(group => {
            const visibleMembers = group.members.slice(0, 4)
            const overflowCount = Math.max(0, group.members.length - visibleMembers.length)
            const groupNetCents = balanceOverview?.groupNetByGroupId[group.id] ?? 0

            return (
              <Link key={group.id} href={`/groups/${group.id}`} className={styles.cardLink}>
                <Card interactive className={styles.groupCard}>
                  <CardContent className={styles.groupCardBody}>
                    <div className={styles.groupTop}>
                      <div className={styles.groupIconWrap}>
                        <Users size={20} className={styles.groupIcon} />
                      </div>
                      <ChevronRight size={18} className={styles.chevron} />
                    </div>

                    <div className={styles.groupMeta}>
                      <h2 className={styles.groupName}>{group.name}</h2>
                      <p className={styles.groupDescription}>{group.description || "No description"}</p>
                    </div>

                    <div className={styles.groupBottom}>
                      <div className={styles.avatarStack}>
                        {visibleMembers.map(member => (
                          <div key={member.id} className={styles.stackedAvatar}>
                            <Avatar fallbackText={member.profile.full_name} src={member.profile.avatar_url} size="sm" />
                          </div>
                        ))}
                        {overflowCount > 0 && <span className={styles.overflowBadge}>+{overflowCount}</span>}
                      </div>

                      <div className={styles.groupStats}>
                        <span className={styles.memberCount}>
                          {group.members.length} {group.members.length === 1 ? "member" : "members"}
                        </span>
                        <span className={groupNetCents < 0 ? styles.balanceBadgeNegative : styles.balanceBadge}>
                          {groupNetCents > 0
                            ? `Owed ${formatCents(groupNetCents)}`
                            : groupNetCents < 0
                              ? `You owe ${formatCents(Math.abs(groupNetCents))}`
                              : "Settled up"}
                        </span>
                      </div>
                    </div>
                  </CardContent>
                </Card>
              </Link>
            )
          })}
        </div>
      )}
    </div>
  )
}
