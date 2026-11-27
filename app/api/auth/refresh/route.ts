import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { TOKEN_COOKIES, verifyIdToken } from "@/lib/auth/tokens"
import { TokenService } from "@/server/services/token.service"

/**
 * POST /api/auth/refresh
 * Rotates refresh_token and issues fresh access_token + id_token cookies.
 */
export async function POST() {
  try {
    const cookieStore = await cookies()
    const refreshToken = cookieStore.get(TOKEN_COOKIES.REFRESH_TOKEN)?.value
    const supabase = await createClient()

    const refreshed = await TokenService.refreshTokens(supabase, refreshToken)

    if (!refreshed) {
      TokenService.clearTokenCookies(cookieStore)
      return NextResponse.json(
        { authenticated: false, error: "Session expired or invalid refresh token" },
        { status: 401 },
      )
    }

    TokenService.writeTokenCookies(cookieStore, refreshed.tokens)
    const idClaims = await verifyIdToken(refreshed.tokens.idToken)

    return NextResponse.json({
      authenticated: true,
      expiresAt: refreshed.tokens.expiresAt,
      user: idClaims
        ? {
            id: idClaims.sub,
            email: idClaims.email,
            fullName: idClaims.fullName,
            username: idClaims.username,
            avatarUrl: idClaims.avatarUrl,
          }
        : {
            id: refreshed.user.id,
            email: refreshed.user.email,
            fullName: refreshed.profile?.full_name || "",
            username: refreshed.profile?.username || "",
            avatarUrl: refreshed.profile?.avatar_url || null,
          },
    })
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to refresh tokens"
    return NextResponse.json({ authenticated: false, error: message }, { status: 500 })
  }
}
