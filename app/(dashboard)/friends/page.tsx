import React from "react"
import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { UserCheck } from "lucide-react"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { extractPreferredCurrency } from "@/lib/constants/currencies"
import { FriendService } from "@/server/services/friend.service"
import { Card, CardContent } from "@/components/ui/card/card"
import { AddFriendDialog } from "@/components/friends/add-friend-dialog"
import { FriendList } from "@/components/friends/friend-list"
import styles from "@/components/friends/friends.module.css"

export const dynamic = "force-dynamic"
export const metadata: Metadata = { title: "Friends" }

export default async function FriendsPage() {
  const { supabase, authData } = await getRequestAuthContext()
  const user = authData?.user

  if (!user) {
    redirect("/login")
  }

  const currentProfile = authData?.profile
  const preferredCurrency = extractPreferredCurrency(currentProfile?.metadata)
  const friends = await FriendService.listFriends(supabase, user.id, preferredCurrency)
  const existingFriendIds = friends.map(item => item.friend.id)
  const currentUserSummary = {
    id: user?.id || "",
    username: currentProfile?.username || user?.email?.split("@")[0] || "user",
    full_name: currentProfile?.full_name || "You",
    avatar_url: currentProfile?.avatar_url || null,
    metadata: currentProfile?.metadata || {},
  }

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <div>
          <h1 className={styles.title}>Friends</h1>
          <p className={styles.subtitle}>Track direct 1-on-1 expenses and balances with friends outside groups.</p>
        </div>

        <AddFriendDialog existingFriendIds={existingFriendIds} />
      </header>

      {friends.length === 0 ? (
        <Card className={styles.emptyCard}>
          <CardContent className={styles.emptyContent}>
            <div className={styles.emptyIconCircle}>
              <UserCheck size={28} className={styles.emptyIcon} />
            </div>
            <h2 className={styles.emptyTitle}>No friends added yet</h2>
            <p className={styles.emptyDescription}>
              Add friends by name, @username, or email to split coffee, rides, and direct bills in seconds.
            </p>
            <AddFriendDialog existingFriendIds={existingFriendIds} />
          </CardContent>
        </Card>
      ) : (
        <FriendList currentUser={currentUserSummary} friends={friends} />
      )}
    </div>
  )
}
