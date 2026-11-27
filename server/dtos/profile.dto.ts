import { z } from "zod"
import { passwordPolicySchema } from "@/server/dtos/auth.dto"
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES, type SupportedCurrency } from "@/lib/constants/currencies"

export { SUPPORTED_CURRENCIES, type SupportedCurrency }

export const updateProfileSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(2, "Full name must be at least 2 characters")
    .max(50, "Full name must be under 50 characters"),
  username: z
    .string()
    .trim()
    .toLowerCase()
    .min(3, "Username must be at least 3 characters")
    .max(30, "Username must be under 30 characters")
    .regex(/^[a-z0-9_]+$/, "Username may only contain lowercase letters, numbers, and underscores"),
  city: z.string().trim().max(60, "City cannot exceed 60 characters").optional().default(""),
  occupation: z.string().trim().max(60, "Occupation cannot exceed 60 characters").optional().default(""),
  preferredCurrency: z.enum(SUPPORTED_CURRENCIES).optional().default(DEFAULT_CURRENCY),
  bio: z.string().trim().max(240, "Bio cannot exceed 240 characters").optional().default(""),
})

export const changePasswordSchema = z
  .object({
    currentPassword: z.string().min(1, "Enter your current password"),
    newPassword: passwordPolicySchema,
    confirmPassword: z.string().min(1, "Please confirm your new password"),
  })
  .refine(data => data.newPassword === data.confirmPassword, {
    message: "New passwords do not match",
    path: ["confirmPassword"],
  })
  .refine(data => data.currentPassword !== data.newPassword, {
    message: "New password must be different from your current password",
    path: ["newPassword"],
  })

export type UpdateProfileDTO = z.input<typeof updateProfileSchema>
export type ChangePasswordDTO = z.input<typeof changePasswordSchema>
