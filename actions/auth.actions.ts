"use server"

import { cookies } from "next/headers"
import { redirect } from "next/navigation"
import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { registerSchema, loginSchema, RegisterDTO, LoginDTO } from "@/server/dtos/auth.dto"
import { AuthService } from "@/server/services/auth.service"
import { TokenService } from "@/server/services/token.service"

export interface ActionResponse<T = null> {
  success: boolean
  data?: T
  error?: string
}

/**
 * Controller Server Action for user registration.
 * Mints and persists access_token, refresh_token, and id_token cookies.
 */
export async function registerAction(input: RegisterDTO): Promise<ActionResponse> {
  try {
    const parsed = registerSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid registration data",
      }
    }

    const supabase = await createClient()
    const result = await AuthService.register(supabase, parsed.data)

    if (result.tokens) {
      const cookieStore = await cookies()
      TokenService.writeTokenCookies(cookieStore, result.tokens)
    }

    revalidatePath("/", "layout")
    return { success: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Registration failed"
    return { success: false, error: message }
  }
}

/**
 * Controller Server Action for user login.
 * Mints and persists access_token, refresh_token, and id_token cookies.
 */
export async function loginAction(input: LoginDTO): Promise<ActionResponse> {
  try {
    const parsed = loginSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid login credentials",
      }
    }

    const supabase = await createClient()
    const result = await AuthService.login(supabase, parsed.data)

    if (result.tokens) {
      const cookieStore = await cookies()
      TokenService.writeTokenCookies(cookieStore, result.tokens)
    }

    revalidatePath("/", "layout")
    return { success: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Invalid email or password"
    return { success: false, error: message }
  }
}

/**
 * Controller Server Action for user logout.
 * Revokes Supabase session and clears access_token, refresh_token, and id_token cookies.
 */
export async function logoutAction(): Promise<void> {
  const supabase = await createClient()
  await AuthService.logout(supabase)

  const cookieStore = await cookies()
  TokenService.clearTokenCookies(cookieStore)

  revalidatePath("/", "layout")
  redirect("/")
}
