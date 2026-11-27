import React from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { ProfileDAO, ProfileRow } from "@/server/daos/profile.dao"
import { GroupDAO } from "@/server/daos/group.dao"
import { FriendDAO } from "@/server/daos/friend.dao"
import { ProfileSettingsView } from "@/components/profile/profile-settings-view"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Profile" }

export default async function ProfilePage() {
  const { supabase, authData } = await getRequestAuthContext()

  if (!authData) {
    redirect("/login")
  }

  const [profileRecord, groupCount, friendCount] = await Promise.all([
    ProfileDAO.getById(supabase, authData.user.id),
    GroupDAO.countForUser(supabase, authData.user.id),
    FriendDAO.countForUser(supabase, authData.user.id),
  ])

  const user = authData.user
  const resolvedProfile: ProfileRow = profileRecord || {
    id: user.id,
    username: user.email?.split("@")[0] || "user",
    full_name: "Splitr User",
    avatar_url: null,
    metadata: {},
    created_at: new Date().toISOString(),
    updated_at: new Date().toISOString(),
  }

  return (
    <ProfileSettingsView
      email={user.email || ""}
      createdAt={resolvedProfile.created_at}
      profile={resolvedProfile}
      groupCount={groupCount}
      friendCount={friendCount}
    />
  )
}
