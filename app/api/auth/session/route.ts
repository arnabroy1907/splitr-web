import { cookies } from "next/headers"
import { NextResponse } from "next/server"
import { createClient } from "@/lib/supabase/server"
import { decodeJwtPayload, isTokenExpiringSoon, TOKEN_COOKIES, verifyIdToken } from "@/lib/auth/tokens"
import { TokenService } from "@/server/services/token.service"
import { ProfileDAO } from "@/server/daos/profile.dao"

/**
 * GET /api/auth/session
 * Verifies current ID token & access token state, returning public identity claims
 * and token expiration timestamp for client session monitoring.
 */
export async function GET() {
  try {
    const cookieStore = await cookies()
    const idToken = cookieStore.get(TOKEN_COOKIES.ID_TOKEN)?.value
    const accessToken = cookieStore.get(TOKEN_COOKIES.ACCESS_TOKEN)?.value

    // Fast path: valid non-expiring ID token & access token
    if (idToken && accessToken && !isTokenExpiringSoon(accessToken, 10)) {
      const claims = await verifyIdToken(idToken)
      if (claims) {
        const decodedAccess = decodeJwtPayload<{ exp?: number }>(accessToken)
        return NextResponse.json({
          authenticated: true,
          expiresAt: decodedAccess?.exp || claims.exp,
          user: {
            id: claims.sub,
            email: claims.email,
            fullName: claims.fullName,
            username: claims.username,
            avatarUrl: claims.avatarUrl,
          },
        })
      }
    }

    // Fallback: verify Supabase session / trigger refresh if needed
    const supabase = await createClient()
    const {
      data: { user },
    } = await supabase.auth.getUser()
    const {
      data: { session },
    } = await supabase.auth.getSession()

    if (!user || !session) {
      return NextResponse.json({ authenticated: false, expiresAt: null, user: null })
    }

    const profile = await ProfileDAO.getById(supabase, user.id)
    const tokens = await TokenService.createTokensFromSession(session, user, profile)
    TokenService.writeTokenCookies(cookieStore, tokens)

    const refreshedClaims = await verifyIdToken(tokens.idToken)

    return NextResponse.json({
      authenticated: true,
      expiresAt: tokens.expiresAt,
      user: refreshedClaims
        ? {
            id: refreshedClaims.sub,
            email: refreshedClaims.email,
            fullName: refreshedClaims.fullName,
            username: refreshedClaims.username,
            avatarUrl: refreshedClaims.avatarUrl,
          }
        : null,
    })
  } catch {
    return NextResponse.json({ authenticated: false, expiresAt: null, user: null })
  }
}
