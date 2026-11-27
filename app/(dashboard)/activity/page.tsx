import React from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { ActivityService } from "@/server/services/activity.service"
import { GroupService } from "@/server/services/group.service"
import { ActivityFeedView } from "@/components/activity/activity-feed-view"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Activity" }

export default async function ActivityPage() {
  const { supabase, authData } = await getRequestAuthContext()
  const user = authData?.user

  if (!user) {
    redirect("/login")
  }

  const [initialPage, groups] = await Promise.all([
    ActivityService.getActivityPage(supabase, { filter: "ALL", limit: 15 }),
    GroupService.listUserGroups(supabase, user.id),
  ])
  const profile = authData?.profile

  const contextGroups = groups.map(g => ({
    id: g.id,
    name: g.name,
    members: g.members.map(m => m.profile),
  }))

  const currentUserSummary = profile || {
    id: user.id,
    username: user.email?.split("@")[0] || "user",
    full_name: "You",
    avatar_url: null,
    metadata: {},
  }

  return (
    <ActivityFeedView
      initialPage={initialPage}
      currentUserId={user.id}
      currentUser={currentUserSummary}
      availableGroups={contextGroups}
    />
  )
}
