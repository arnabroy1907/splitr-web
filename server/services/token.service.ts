import { Session, SupabaseClient, User } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { ProfileDAO, ProfileRow } from "@/server/daos/profile.dao"
import {
  ACCESS_TOKEN_DEFAULT_TTL_SECONDS,
  buildTokenCookieOptions,
  REFRESH_TOKEN_MAX_AGE_SECONDS,
  SessionTokens,
  signIdToken,
  TOKEN_COOKIES,
  TokenCookieOptions,
} from "@/lib/auth/tokens"

export interface CookieStoreAdapter {
  set(name: string, value: string, options?: Partial<TokenCookieOptions>): void
  delete?(name: string): void
}

export class TokenService {
  /**
   * Generates a complete SessionTokens bundle (access_token, refresh_token, signed id_token)
   * from a valid Supabase Session and linked user profile.
   */
  static async createTokensFromSession(
    session: Session,
    user: User,
    profile?: ProfileRow | null,
  ): Promise<SessionTokens> {
    const now = Math.floor(Date.now() / 1000)
    const expiresAt =
      typeof session.expires_at === "number" && session.expires_at > now
        ? session.expires_at
        : now + (session.expires_in || ACCESS_TOKEN_DEFAULT_TTL_SECONDS)

    const metadata = (user.user_metadata || {}) as Record<string, unknown>
    const email = user.email || ""
    const username =
      profile?.username ||
      (typeof metadata.username === "string" ? metadata.username : "") ||
      email.split("@")[0] ||
      "user"
    const fullName =
      profile?.full_name ||
      (typeof metadata.full_name === "string" ? metadata.full_name : "") ||
      (typeof metadata.name === "string" ? metadata.name : "") ||
      username
    const avatarUrl =
      profile?.avatar_url ?? (typeof metadata.avatar_url === "string" ? metadata.avatar_url : null) ?? null
    const nestedMeta =
      metadata.profile_metadata && typeof metadata.profile_metadata === "object"
        ? (metadata.profile_metadata as Record<string, unknown>)
        : undefined
    const preferredCurrency =
      typeof profile?.metadata?.preferred_currency === "string"
        ? profile.metadata.preferred_currency
        : typeof nestedMeta?.preferred_currency === "string"
          ? nestedMeta.preferred_currency
          : undefined

    const idToken = await signIdToken(
      {
        sub: user.id,
        email,
        fullName,
        username,
        avatarUrl,
        preferredCurrency,
      },
      expiresAt,
    )

    return {
      accessToken: session.access_token,
      refreshToken: session.refresh_token,
      idToken,
      expiresAt,
    }
  }

  /**
   * Persists access_token, refresh_token, and id_token in HttpOnly cookies.
   */
  static writeTokenCookies(cookieStore: CookieStoreAdapter, tokens: SessionTokens): void {
    const now = Math.floor(Date.now() / 1000)
    const accessMaxAge = Math.max(60, tokens.expiresAt - now)

    cookieStore.set(TOKEN_COOKIES.ACCESS_TOKEN, tokens.accessToken, buildTokenCookieOptions(accessMaxAge))
    cookieStore.set(
      TOKEN_COOKIES.REFRESH_TOKEN,
      tokens.refreshToken,
      buildTokenCookieOptions(REFRESH_TOKEN_MAX_AGE_SECONDS),
    )
    cookieStore.set(TOKEN_COOKIES.ID_TOKEN, tokens.idToken, buildTokenCookieOptions(accessMaxAge))
  }

  /**
   * Removes all Splitr token cookies (used on logout or invalid/revoked session).
   */
  static clearTokenCookies(cookieStore: CookieStoreAdapter): void {
    const expiredOptions = buildTokenCookieOptions(0)
    for (const cookieName of Object.values(TOKEN_COOKIES)) {
      if (cookieStore.delete) {
        cookieStore.delete(cookieName)
      } else {
        cookieStore.set(cookieName, "", expiredOptions)
      }
    }
  }

  /**
   * Executes refresh token rotation via Supabase Auth and returns newly issued tokens + profile.
   */
  static async refreshTokens(
    supabase: SupabaseClient<Database>,
    refreshToken?: string,
  ): Promise<{ tokens: SessionTokens; user: User; profile: ProfileRow | null } | null> {
    const { data, error } = refreshToken
      ? await supabase.auth.refreshSession({ refresh_token: refreshToken })
      : await supabase.auth.refreshSession()

    if (error || !data.session || !data.user) {
      return null
    }

    const profile = await ProfileDAO.getById(supabase, data.user.id)
    const tokens = await this.createTokensFromSession(data.session, data.user, profile)

    return {
      tokens,
      user: data.user,
      profile,
    }
  }
}
