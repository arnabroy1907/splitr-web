import { createServerClient } from "@supabase/ssr"
import { NextResponse, type NextRequest } from "next/server"
import type { Database } from "@/types/database"
import { isTokenExpiringSoon, TOKEN_COOKIES, verifyIdToken } from "@/lib/auth/tokens"
import { TokenService } from "@/server/services/token.service"
import { ProfileDAO } from "@/server/daos/profile.dao"

export async function updateSession(request: NextRequest) {
  let supabaseResponse = NextResponse.next({
    request,
  })

  const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL
  const supabaseAnonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY

  if (!supabaseUrl || !supabaseAnonKey) {
    return supabaseResponse
  }

  const supabase = createServerClient<Database>(supabaseUrl, supabaseAnonKey, {
    cookies: {
      getAll() {
        return request.cookies.getAll()
      },
      setAll(cookiesToSet) {
        cookiesToSet.forEach(({ name, value }) => request.cookies.set(name, value))
        supabaseResponse = NextResponse.next({
          request,
        })
        cookiesToSet.forEach(({ name, value, options }) => supabaseResponse.cookies.set(name, value, options))
      },
    },
  })

  // 1. Validate authenticated user (triggers @supabase/ssr refresh if needed)
  let {
    data: { user },
  } = await supabase.auth.getUser()

  let {
    data: { session },
  } = await supabase.auth.getSession()

  // 2. Fallback: if user/session missing or access token expiring soon, attempt explicit refresh via splitr_refresh_token
  const storedRefreshToken = request.cookies.get(TOKEN_COOKIES.REFRESH_TOKEN)?.value
  if ((!user || !session || isTokenExpiringSoon(session.access_token)) && storedRefreshToken) {
    const refreshed = await supabase.auth.refreshSession({
      refresh_token: storedRefreshToken,
    })
    if (!refreshed.error && refreshed.data.session && refreshed.data.user) {
      user = refreshed.data.user
      session = refreshed.data.session
    }
  }

  // 3. Synchronize access_token, refresh_token, and signed id_token cookies
  if (user && session) {
    const cookieAccessToken = request.cookies.get(TOKEN_COOKIES.ACCESS_TOKEN)?.value
    const cookieIdToken = request.cookies.get(TOKEN_COOKIES.ID_TOKEN)?.value
    const validIdToken = cookieIdToken ? await verifyIdToken(cookieIdToken) : null

    const needsTokenSync = cookieAccessToken !== session.access_token || !validIdToken || validIdToken.sub !== user.id

    if (needsTokenSync) {
      const profile = await ProfileDAO.getById(supabase, user.id)
      const tokens = await TokenService.createTokensFromSession(session, user, profile)

      // Update request cookies so downstream Server Components see fresh tokens immediately
      request.cookies.set(TOKEN_COOKIES.ACCESS_TOKEN, tokens.accessToken)
      request.cookies.set(TOKEN_COOKIES.REFRESH_TOKEN, tokens.refreshToken)
      request.cookies.set(TOKEN_COOKIES.ID_TOKEN, tokens.idToken)

      TokenService.writeTokenCookies(supabaseResponse.cookies, tokens)
    }
  } else {
    // Clear any stale token cookies when unauthenticated
    const hasStaleToken =
      request.cookies.has(TOKEN_COOKIES.ACCESS_TOKEN) ||
      request.cookies.has(TOKEN_COOKIES.REFRESH_TOKEN) ||
      request.cookies.has(TOKEN_COOKIES.ID_TOKEN)

    if (hasStaleToken) {
      TokenService.clearTokenCookies(supabaseResponse.cookies)
    }
  }

  // 4. Route Protection & Redirects
  const pathname = request.nextUrl.pathname

  // Redirect legacy /dashboard route to root /
  if (pathname === "/dashboard" || pathname.startsWith("/dashboard/")) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    const redirectResponse = NextResponse.redirect(url)
    copyResponseCookies(supabaseResponse, redirectResponse)
    return redirectResponse
  }

  const isAuthPage = pathname.startsWith("/login") || pathname.startsWith("/register")
  const isProtectedPage =
    pathname.startsWith("/groups") ||
    pathname.startsWith("/friends") ||
    pathname.startsWith("/activity") ||
    pathname.startsWith("/profile")

  if (!user && isProtectedPage) {
    const url = request.nextUrl.clone()
    url.pathname = "/login"
    const redirectResponse = NextResponse.redirect(url)
    copyResponseCookies(supabaseResponse, redirectResponse)
    return redirectResponse
  }

  if (user && isAuthPage) {
    const url = request.nextUrl.clone()
    url.pathname = "/"
    const redirectResponse = NextResponse.redirect(url)
    copyResponseCookies(supabaseResponse, redirectResponse)
    return redirectResponse
  }

  return supabaseResponse
}

/**
 * Preserves updated/rotated session cookies across redirect responses.
 */
function copyResponseCookies(source: NextResponse, target: NextResponse): void {
  for (const cookie of source.cookies.getAll()) {
    target.cookies.set(cookie)
  }
}
