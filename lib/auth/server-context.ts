import { cache } from "react"
import { cookies } from "next/headers"
import { createClient } from "@/lib/supabase/server"
import { TOKEN_COOKIES } from "@/lib/auth/tokens"
import { AuthService } from "@/server/services/auth.service"

/**
 * Request-scoped cached auth & Supabase client resolution shared between
 * nested layouts and Server Component pages to avoid duplicate getUser calls.
 */
export const getRequestAuthContext = cache(async () => {
  const [supabase, cookieStore] = await Promise.all([createClient(), cookies()])
  const idToken = cookieStore.get(TOKEN_COOKIES.ID_TOKEN)?.value
  const authData = await AuthService.getCurrentUser(supabase, idToken)
  return { supabase, authData }
})
