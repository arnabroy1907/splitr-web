/**
 * Cryptographic JWT & Cookie Token primitives for Splitr.
 * Uses Web Crypto API (crypto.subtle) so it works identically in both
 * Next.js Edge/Proxy runtime and Node.js Server Components / Actions.
 */

export const TOKEN_COOKIES = {
  ACCESS_TOKEN: "splitr_access_token",
  REFRESH_TOKEN: "splitr_refresh_token",
  ID_TOKEN: "splitr_id_token",
} as const

export const REFRESH_TOKEN_MAX_AGE_SECONDS = 60 * 60 * 24 * 30 // 30 days
export const ACCESS_TOKEN_DEFAULT_TTL_SECONDS = 60 * 60 // 1 hour
export const TOKEN_REFRESH_BUFFER_SECONDS = 60 // Refresh 60s before expiry

export interface IdTokenPayload {
  sub: string
  email: string
  fullName: string
  username: string
  avatarUrl: string | null
  preferredCurrency?: string
  iss: "splitr-auth"
  aud: "splitr-web"
  iat: number
  exp: number
}

export interface SessionTokens {
  accessToken: string
  refreshToken: string
  idToken: string
  expiresAt: number // Unix timestamp in seconds
}

function getJwtSecretString(): string {
  if (process.env.AUTH_JWT_SECRET && process.env.AUTH_JWT_SECRET.length >= 16) {
    return process.env.AUTH_JWT_SECRET
  }
  // Deterministic fallback derived from project env for local development
  const urlSeed = process.env.NEXT_PUBLIC_SUPABASE_URL || "http://localhost:3000"
  return `splitr-local-id-token-signing-key::${urlSeed}`
}

function base64UrlEncode(data: Uint8Array): string {
  let binary = ""
  for (let i = 0; i < data.length; i++) {
    binary += String.fromCharCode(data[i])
  }
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "")
}

function base64UrlDecode(str: string): Uint8Array {
  const padded = str.replace(/-/g, "+").replace(/_/g, "/") + "=".repeat((4 - (str.length % 4)) % 4)
  const binary = atob(padded)
  const bytes = new Uint8Array(binary.length)
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i)
  }
  return bytes
}

function encodeJsonPart(obj: unknown): string {
  const json = JSON.stringify(obj)
  const bytes = new TextEncoder().encode(json)
  return base64UrlEncode(bytes)
}

async function getHmacKey(usage: KeyUsage[]): Promise<CryptoKey> {
  const secretBytes = new TextEncoder().encode(getJwtSecretString())
  return crypto.subtle.importKey("raw", secretBytes, { name: "HMAC", hash: "SHA-256" }, false, usage)
}

/**
 * Signs an OIDC-style ID Token JWT containing user identity claims.
 */
export async function signIdToken(
  claims: Omit<IdTokenPayload, "iss" | "aud" | "iat" | "exp">,
  expiresAt?: number,
): Promise<string> {
  const now = Math.floor(Date.now() / 1000)
  const exp = expiresAt && expiresAt > now ? expiresAt : now + ACCESS_TOKEN_DEFAULT_TTL_SECONDS

  const header = { alg: "HS256", typ: "JWT" }
  const payload: IdTokenPayload = {
    ...claims,
    iss: "splitr-auth",
    aud: "splitr-web",
    iat: now,
    exp,
  }

  const signingInput = `${encodeJsonPart(header)}.${encodeJsonPart(payload)}`
  const key = await getHmacKey(["sign"])
  const signatureBuffer = await crypto.subtle.sign("HMAC", key, new TextEncoder().encode(signingInput))
  const signature = base64UrlEncode(new Uint8Array(signatureBuffer))

  return `${signingInput}.${signature}`
}

/**
 * Verifies an ID Token's HMAC-SHA256 signature, issuer, audience, and expiration.
 * Returns the decoded IdTokenPayload if valid, or null otherwise.
 */
export async function verifyIdToken(token: string): Promise<IdTokenPayload | null> {
  try {
    const parts = token.split(".")
    if (parts.length !== 3) return null

    const [encodedHeader, encodedPayload, encodedSignature] = parts
    const signingInput = `${encodedHeader}.${encodedPayload}`

    const key = await getHmacKey(["verify"])
    const signatureBytes = base64UrlDecode(encodedSignature)
    const isValid = await crypto.subtle.verify(
      "HMAC",
      key,
      signatureBytes.buffer as ArrayBuffer,
      new TextEncoder().encode(signingInput),
    )

    if (!isValid) return null

    const payloadJson = new TextDecoder().decode(base64UrlDecode(encodedPayload))
    const payload = JSON.parse(payloadJson) as IdTokenPayload

    const now = Math.floor(Date.now() / 1000)
    if (
      payload.iss !== "splitr-auth" ||
      payload.aud !== "splitr-web" ||
      !payload.sub ||
      typeof payload.exp !== "number" ||
      payload.exp <= now
    ) {
      return null
    }

    return payload
  } catch {
    return null
  }
}

/**
 * Decodes the payload of any standard JWT (without signature verification)
 * to inspect claims like `exp` on Supabase access tokens.
 */
export function decodeJwtPayload<T = Record<string, unknown>>(token: string): T | null {
  try {
    const parts = token.split(".")
    if (parts.length !== 3) return null
    const payloadJson = new TextDecoder().decode(base64UrlDecode(parts[1]))
    return JSON.parse(payloadJson) as T
  } catch {
    return null
  }
}

/**
 * Returns true if the access token is expired or within `bufferSeconds` of expiring.
 */
export function isTokenExpiringSoon(
  accessToken: string | undefined | null,
  bufferSeconds = TOKEN_REFRESH_BUFFER_SECONDS,
): boolean {
  if (!accessToken) return true
  const decoded = decodeJwtPayload<{ exp?: number }>(accessToken)
  if (!decoded || typeof decoded.exp !== "number") return true
  const now = Math.floor(Date.now() / 1000)
  return decoded.exp - now <= bufferSeconds
}

export interface TokenCookieOptions {
  httpOnly: boolean
  sameSite: "lax" | "strict" | "none"
  path: string
  secure: boolean
  maxAge: number
}

export function buildTokenCookieOptions(maxAge: number): TokenCookieOptions {
  return {
    httpOnly: true,
    sameSite: "lax",
    path: "/",
    secure: process.env.NODE_ENV === "production",
    maxAge: Math.max(0, Math.floor(maxAge)),
  }
}
