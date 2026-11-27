import type { Metadata } from "next"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { extractPreferredCurrency } from "@/lib/constants/currencies"
import { GroupService } from "@/server/services/group.service"
import { FriendDAO } from "@/server/daos/friend.dao"
import { ActivityService } from "@/server/services/activity.service"
import { BalanceService } from "@/server/services/balance.service"
import { DashboardView } from "@/components/dashboard/dashboard-view"
import { LandingView } from "@/components/landing/landing-view"

export const dynamic = "force-dynamic"

export async function generateMetadata(): Promise<Metadata> {
  const { authData } = await getRequestAuthContext()
  return authData ? { title: "Dashboard" } : { title: { absolute: "Splitr — Effortless Expense Sharing" } }
}

export default async function HomePage() {
  const { supabase, authData } = await getRequestAuthContext()

  if (authData) {
    const preferredCurrency = extractPreferredCurrency(authData.profile?.metadata)
    const [groups, friends, recentActivityPage, ledgers] = await Promise.all([
      GroupService.listUserGroups(supabase, authData.user.id),
      FriendDAO.getFriendsForUser(supabase, authData.user.id),
      ActivityService.getActivityPage(supabase, { filter: "ALL", limit: 5 }),
      BalanceService.fetchDashboardLedgers(supabase),
    ])

    const balanceOverview = BalanceService.computeDashboardOverviewFromLedgers(
      authData.user.id,
      groups,
      ledgers.rawExpenses,
      ledgers.rawSettlements,
      preferredCurrency,
    )

    const contextGroups = groups.map(g => ({
      id: g.id,
      name: g.name,
      members: g.members.map(m => m.profile),
    }))

    const contextFriends = friends.map(f => f.friend)

    return (
      <DashboardView
        currentUserId={authData.user.id}
        profile={authData.profile}
        groups={contextGroups}
        friends={contextFriends}
        recentActivity={recentActivityPage.items}
        balanceOverview={balanceOverview}
      />
    )
  }

  return <LandingView />
}
