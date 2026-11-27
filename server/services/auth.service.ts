import { Session, SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import { RegisterDTO, LoginDTO } from "@/server/dtos/auth.dto"
import { ProfileDAO, ProfileRow } from "@/server/daos/profile.dao"
import { IdTokenPayload, SessionTokens, verifyIdToken } from "@/lib/auth/tokens"
import { TokenService } from "@/server/services/token.service"

export interface AuthResult {
  userId: string
  email: string
  profile?: ProfileRow | null
  session?: Session | null
  tokens?: SessionTokens | null
}

export interface CurrentAuthContext {
  user: {
    id: string
    email?: string
  }
  profile: ProfileRow | null
  idTokenClaims: IdTokenPayload | null
}

export class AuthService {
  /**
   * Registers a new user with Supabase Auth, triggers profile creation,
   * and issues access_token, refresh_token, and signed id_token.
   */
  static async register(supabase: SupabaseClient<Database>, dto: RegisterDTO): Promise<AuthResult> {
    // 1. Generate a clean unique handle from email prefix
    let baseUsername = dto.email
      .split("@")[0]
      .toLowerCase()
      .replace(/[^a-z0-9_]/g, "")

    if (baseUsername.length < 3) {
      baseUsername = `user_${baseUsername}`
    }

    let finalUsername = baseUsername
    let isAvailable = await ProfileDAO.isUsernameAvailable(supabase, finalUsername)

    // If collision exists, append a random 4-digit suffix
    let attempts = 0
    while (!isAvailable && attempts < 5) {
      const suffix = Math.floor(1000 + Math.random() * 9000)
      finalUsername = `${baseUsername}_${suffix}`.slice(0, 20)
      isAvailable = await ProfileDAO.isUsernameAvailable(supabase, finalUsername)
      attempts++
    }

    // 2. Sign up with Supabase GoTrue
    const { data, error } = await supabase.auth.signUp({
      email: dto.email,
      password: dto.password,
      options: {
        data: {
          username: finalUsername,
          full_name: dto.fullName,
        },
      },
    })

    if (error) {
      throw new Error(error.message)
    }

    if (!data.user) {
      throw new Error("Registration failed: no user was returned.")
    }

    let tokens: SessionTokens | null = null
    if (data.session) {
      tokens = await TokenService.createTokensFromSession(data.session, data.user, {
        id: data.user.id,
        username: finalUsername,
        full_name: dto.fullName,
        avatar_url: null,
        metadata: {},
        created_at: new Date().toISOString(),
        updated_at: new Date().toISOString(),
      })
    }

    return {
      userId: data.user.id,
      email: data.user.email || dto.email,
      session: data.session,
      tokens,
    }
  }

  /**
   * Logs in a user using email and password, returning linked profile
   * and minted session tokens (access_token, refresh_token, id_token).
   */
  static async login(supabase: SupabaseClient<Database>, dto: LoginDTO): Promise<AuthResult> {
    const { data, error } = await supabase.auth.signInWithPassword({
      email: dto.email,
      password: dto.password,
    })

    if (error) {
      throw new Error(error.message)
    }

    if (!data.user || !data.session) {
      throw new Error("Login failed: no user session returned.")
    }

    const profile = await ProfileDAO.getById(supabase, data.user.id)
    const tokens = await TokenService.createTokensFromSession(data.session, data.user, profile)

    return {
      userId: data.user.id,
      email: data.user.email || dto.email,
      profile,
      session: data.session,
      tokens,
    }
  }

  /**
   * Logs out the current session and revokes Supabase refresh token.
   */
  static async logout(supabase: SupabaseClient<Database>): Promise<void> {
    const { error } = await supabase.auth.signOut()
    if (error) {
      throw new Error(error.message)
    }
  }

  /**
   * Returns current authenticated user & profile, validating the ID Token JWT first
   * and verifying active session status with Supabase Auth.
   */
  static async getCurrentUser(
    supabase: SupabaseClient<Database>,
    idTokenValue?: string,
  ): Promise<CurrentAuthContext | null> {
    // 1. Validate Supabase authenticated user (handles access token verification)
    const {
      data: { user },
      error,
    } = await supabase.auth.getUser()

    if (error || !user) {
      return null
    }

    // 2. Verify cryptographic ID Token if present and matching the authenticated user
    let idTokenClaims: IdTokenPayload | null = null
    if (idTokenValue) {
      const verified = await verifyIdToken(idTokenValue)
      if (verified && verified.sub === user.id) {
        idTokenClaims = verified
      }
    }

    // 3. Reconstruct profile from ID Token claims or fetch from ProfileDAO
    let profile: ProfileRow | null = null
    if (idTokenClaims) {
      profile = {
        id: idTokenClaims.sub,
        username: idTokenClaims.username,
        full_name: idTokenClaims.fullName,
        avatar_url: idTokenClaims.avatarUrl,
        metadata: idTokenClaims.preferredCurrency ? { preferred_currency: idTokenClaims.preferredCurrency } : {},
        created_at: user.created_at,
        updated_at: user.updated_at || user.created_at,
      }
    } else {
      profile = await ProfileDAO.getById(supabase, user.id)
    }

    return {
      user: {
        id: user.id,
        email: user.email,
      },
      profile,
      idTokenClaims,
    }
  }
}
