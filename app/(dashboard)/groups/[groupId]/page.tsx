import React from "react"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft, Users, Receipt } from "lucide-react"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { GroupService } from "@/server/services/group.service"
import { ExpenseService } from "@/server/services/expense.service"
import { BalanceService } from "@/server/services/balance.service"
import { SettlementService } from "@/server/services/settlement.service"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { Card, CardContent } from "@/components/ui/card/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs/tabs"
import { AddMemberDialog } from "@/components/groups/add-member-dialog"
import { MemberRoster } from "@/components/groups/member-roster"
import { AddExpenseDialog } from "@/components/expenses/add-expense-dialog"
import { ExpenseList } from "@/components/expenses/expense-list"
import { SettleUpDialog } from "@/components/settlements/settle-up-dialog"
import { GroupBalancesPanel } from "@/components/settlements/group-balances-panel"
import styles from "./group-detail.module.css"

export const dynamic = "force-dynamic"

export default async function GroupDetailPage({ params }: { params: Promise<{ groupId: string }> }) {
  const [{ groupId }, { supabase, authData }] = await Promise.all([params, getRequestAuthContext()])
  const user = authData?.user

  if (!user) {
    redirect("/login")
  }

  const [detail, expenses, settlements] = await Promise.all([
    GroupService.getGroupDetail(supabase, groupId, user.id),
    ExpenseService.listGroupExpenses(supabase, groupId, user.id),
    SettlementService.listGroupSettlements(supabase, groupId, user.id),
  ])

  if (!detail) {
    return (
      <Card className={styles.notFoundCard}>
        <CardContent className={styles.notFoundContent}>
          <h1 className={styles.notFoundTitle}>Group not found</h1>
          <p className={styles.notFoundText}>This group does not exist or you do not have access to view it.</p>
          <Link href="/groups">
            <Button variant="secondary" size="md">
              <ArrowLeft size={16} />
              <span>Back to Groups</span>
            </Button>
          </Link>
        </CardContent>
      </Card>
    )
  }

  const { group, currentUserRole } = detail
  const memberProfiles = group.members.map(m => m.profile)
  const balances = await BalanceService.getGroupBalances(supabase, group.id, user.id, memberProfiles)

  const existingMemberIds = group.members.map(m => m.user_id)
  const memberIdSet = new Set(existingMemberIds)
  const settleableDebts = balances.simplifiedDebts.filter(d => memberIdSet.has(d.from.id) && memberIdSet.has(d.to.id))
  const suggestedUserDebt = settleableDebts.find(d => d.from.id === user.id) || settleableDebts[0]
  const currentUserMember = group.members.find(m => m.user_id === user.id)
  const currentUserProfile = currentUserMember?.profile || {
    id: user.id,
    username: user.email?.split("@")[0] || "user",
    full_name: "You",
    avatar_url: null,
    metadata: {},
  }

  const lockedGroup = {
    id: group.id,
    name: group.name,
    members: memberProfiles,
  }

  const headerAvatars = memberProfiles.slice(0, 5)
  const overflowAvatarCount = Math.max(0, memberProfiles.length - headerAvatars.length)

  return (
    <div className={styles.page}>
      <div className={styles.breadcrumbRow}>
        <Link href="/groups" className={styles.backLink}>
          <ArrowLeft size={16} />
          <span>Back to Groups</span>
        </Link>
      </div>

      {/* Group Hero Header */}
      <header className={styles.groupHeader}>
        <div className={styles.headerInfo}>
          <div className={styles.iconWrap}>
            <Users size={24} className={styles.groupIcon} />
          </div>
          <div>
            <div className={styles.titleRow}>
              <h1 className={styles.title}>{group.name}</h1>
              <span className={styles.memberPill}>
                {group.members.length} {group.members.length === 1 ? "member" : "members"}
              </span>
            </div>
            {group.description && <p className={styles.description}>{group.description}</p>}
            <div className={styles.headerAvatarRow}>
              {headerAvatars.map(member => (
                <div key={member.id} className={styles.stackedAvatar} title={member.full_name}>
                  <Avatar fallbackText={member.full_name} src={member.avatar_url} size="sm" />
                </div>
              ))}
              {overflowAvatarCount > 0 && <span className={styles.overflowBadge}>+{overflowAvatarCount}</span>}
            </div>
          </div>
        </div>

        <div className={styles.headerActions}>
          <AddExpenseDialog currentUser={currentUserProfile} lockedGroup={lockedGroup} />
          {group.members.length >= 2 && (
            <SettleUpDialog
              currentUserId={user.id}
              participants={memberProfiles}
              groupId={group.id}
              groupName={group.name}
              defaultPayerId={suggestedUserDebt?.from.id}
              defaultPayeeId={suggestedUserDebt?.to.id}
              defaultAmountCents={suggestedUserDebt?.amountCents}
            />
          )}
          {currentUserRole === "admin" && <AddMemberDialog groupId={group.id} existingMemberIds={existingMemberIds} />}
        </div>
      </header>

      {/* Tabs: Expenses, Balances & Members */}
      <Tabs defaultValue="expenses">
        <TabsList>
          <TabsTrigger value="expenses">Expenses ({expenses.length})</TabsTrigger>
          <TabsTrigger value="balances">Balances ({balances.simplifiedDebts.length})</TabsTrigger>
          <TabsTrigger value="members">Members ({group.members.length})</TabsTrigger>
        </TabsList>

        <TabsContent value="expenses" className={styles.tabPanel}>
          {expenses.length === 0 ? (
            <Card className={styles.emptyCard}>
              <CardContent className={styles.emptyContent}>
                <div className={styles.emptyIconCircle}>
                  <Receipt size={26} className={styles.emptyIcon} />
                </div>
                <h3 className={styles.emptyTitle}>No expenses logged yet</h3>
                <p className={styles.emptyDescription}>
                  Add your first bill in {group.name} to split equally, by exact dollar amounts, or by custom
                  percentages.
                </p>
                <AddExpenseDialog currentUser={currentUserProfile} lockedGroup={lockedGroup} />
              </CardContent>
            </Card>
          ) : (
            <ExpenseList
              expenses={expenses}
              currentUserId={user.id}
              currentUser={currentUserProfile}
              availableGroups={[lockedGroup]}
            />
          )}
        </TabsContent>

        <TabsContent value="balances" className={styles.tabPanel}>
          <GroupBalancesPanel
            groupId={group.id}
            groupName={group.name}
            currentUserId={user.id}
            members={memberProfiles}
            balances={balances}
            settlements={settlements}
          />
        </TabsContent>

        <TabsContent value="members" className={styles.tabPanel}>
          <MemberRoster
            groupId={group.id}
            members={group.members}
            currentUserId={user.id}
            currentUserRole={currentUserRole}
          />
        </TabsContent>
      </Tabs>
    </div>
  )
}
