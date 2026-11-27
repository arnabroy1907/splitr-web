import React from "react"
import { getRequestAuthContext } from "@/lib/auth/server-context"
import { DashboardShell } from "@/components/dashboard/dashboard-shell"

export default async function DashboardLayout({ children }: { children: React.ReactNode }) {
  const { authData } = await getRequestAuthContext()

  if (!authData) {
    // Allow unauthenticated `/` to render LandingView cleanly; protected sub-routes redirect via middleware/page guards
    return <>{children}</>
  }

  return (
    <DashboardShell user={authData.user} profile={authData.profile}>
      {children}
    </DashboardShell>
  )
}
