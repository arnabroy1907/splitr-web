import React from "react"
import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ArrowLeft, ArrowDownLeft, ArrowUpRight, Users, UserPlus, Receipt } from "lucide-react"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { extractPreferredCurrency, sortNonZeroCurrencyAmounts, SupportedCurrency } from "@/lib/constants/currencies"
import { GroupService } from "@/server/services/group.service"
import { ExpenseService } from "@/server/services/expense.service"
import { BalanceService } from "@/server/services/balance.service"
import { SettlementService } from "@/server/services/settlement.service"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { Card, CardContent, CardHeader } from "@/components/ui/card/card"
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs/tabs"
import { CurrencyBalanceDisplay } from "@/components/shared/currency-balance-display"
import { AddMemberDialog } from "@/components/groups/add-member-dialog"
import { MemberRoster } from "@/components/groups/member-roster"
import { AddExpenseDialog } from "@/components/expenses/add-expense-dialog"
import { ExpenseList } from "@/components/expenses/expense-list"
import { SettleUpDialog } from "@/components/settlements/settle-up-dialog"
import { GroupBalancesPanel } from "@/components/settlements/group-balances-panel"
import styles from "./group-detail.module.css"

export const dynamic = "force-dynamic"

export async function generateMetadata({ params }: { params: Promise<{ groupId: string }> }): Promise<Metadata> {
  const [{ groupId }, { supabase, authData }] = await Promise.all([params, getRequestAuthContext()])
  if (!authData?.user) return { title: "Group" }
  const detail = await GroupService.getGroupDetail(supabase, groupId, authData.user.id)
  return { title: detail?.group.name || "Group" }
}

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
  const preferredCurrency = extractPreferredCurrency(authData?.profile?.metadata)
  const balances = await BalanceService.getGroupBalances(supabase, group.id, user.id, memberProfiles, preferredCurrency)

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

  const owedMap = new Map<SupportedCurrency, number>()
  const oweMap = new Map<SupportedCurrency, number>()
  const owedByMembers = new Set<string>()
  const oweToMembers = new Set<string>()

  for (const debt of balances.simplifiedDebts) {
    if (debt.to.id === user.id) {
      owedMap.set(debt.currency, (owedMap.get(debt.currency) ?? 0) + debt.amountCents)
      owedByMembers.add(debt.from.id)
    } else if (debt.from.id === user.id) {
      oweMap.set(debt.currency, (oweMap.get(debt.currency) ?? 0) + debt.amountCents)
      oweToMembers.add(debt.to.id)
    }
  }

  const groupOwedToYou = sortNonZeroCurrencyAmounts(
    Array.from(owedMap.entries()).map(([currency, amountCents]) => ({ currency, amountCents })),
    balances.displayCurrency,
  )
  const groupYouOwe = sortNonZeroCurrencyAmounts(
    Array.from(oweMap.entries()).map(([currency, amountCents]) => ({ currency, amountCents })),
    balances.displayCurrency,
  )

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
              {currentUserRole === "admin" && (
                <AddMemberDialog
                  groupId={group.id}
                  existingMemberIds={existingMemberIds}
                  trigger={
                    <Button type="button" variant="ghost" size="sm" className={styles.inviteInlineBtn}>
                      <UserPlus size={13} />
                      <span>Invite</span>
                    </Button>
                  }
                />
              )}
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
              defaultCurrency={suggestedUserDebt?.currency || balances.displayCurrency}
            />
          )}
        </div>
      </header>

      {/* Group KPI Balance Cards */}
      <section className={styles.kpiGrid}>
        <Card>
          <CardHeader>
            <span className={styles.kpiLabel}>Your Group Balance</span>
          </CardHeader>
          <CardContent>
            {(() => {
              const myBalances = balances.myNetBalances
              const primaryBalance = myBalances[0]
              return (
                <>
                  <CurrencyBalanceDisplay
                    balances={myBalances}
                    fallbackCurrency={balances.displayCurrency}
                    variant="kpi"
                    tone="signed"
                    maxVisiblePills={3}
                  />
                  <p className={styles.kpiHelper}>
                    {myBalances.length === 0
                      ? "All settled up in this group"
                      : myBalances.length > 1
                        ? `Across ${myBalances.length} currencies`
                        : primaryBalance.amountCents > 0
                          ? "Overall, you are owed in this group"
                          : "Overall, you owe in this group"}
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
              balances={groupOwedToYou}
              fallbackCurrency={balances.displayCurrency}
              variant="kpi"
              tone="owed"
              maxVisiblePills={3}
            />
            <p className={styles.kpiHelper}>
              {owedByMembers.size} {owedByMembers.size === 1 ? "member owes you" : "members owe you"}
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
              balances={groupYouOwe}
              fallbackCurrency={balances.displayCurrency}
              variant="kpi"
              tone="owe"
              maxVisiblePills={3}
            />
            <p className={styles.kpiHelper}>
              You owe {oweToMembers.size} {oweToMembers.size === 1 ? "member" : "members"}
            </p>
          </CardContent>
        </Card>
      </section>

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
                  Add your first bill in {group.name} to split equally, by exact amounts, or by custom percentages.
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
          {currentUserRole === "admin" && (
            <div className={styles.membersToolbar}>
              <div className={styles.membersToolbarCopy}>
                <h3 className={styles.membersToolbarTitle}>Group Members</h3>
                <p className={styles.membersToolbarSub}>Manage roles or invite new members to {group.name}</p>
              </div>
              <AddMemberDialog groupId={group.id} existingMemberIds={existingMemberIds} />
            </div>
          )}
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
