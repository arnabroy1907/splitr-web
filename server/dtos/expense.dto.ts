import { z } from "zod"
import { DEFAULT_CURRENCY, SUPPORTED_CURRENCIES } from "@/lib/constants/currencies"

export const EXPENSE_CATEGORIES = [
  "general",
  "food",
  "transport",
  "lodging",
  "utilities",
  "entertainment",
  "shopping",
] as const

export const splitParticipantInputSchema = z.object({
  userId: z.string().uuid("Invalid participant user ID"),
  amountCents: z.number().int().min(0, "Split amount cannot be negative").optional(),
  percentage: z.number().min(0, "Percentage cannot be negative").max(100).optional(),
})

export const createExpenseSchema = z.object({
  groupId: z.string().uuid("Invalid group ID").nullable().optional(),
  description: z
    .string()
    .trim()
    .min(1, "Enter an expense description")
    .max(120, "Description cannot exceed 120 characters"),
  amountCents: z
    .number()
    .int("Amount must be in whole cents")
    .positive("Amount must be greater than zero")
    .max(100_000_000, "Amount exceeds maximum allowed"),
  currency: z.enum(SUPPORTED_CURRENCIES).optional().default(DEFAULT_CURRENCY),
  paidBy: z.string().uuid("Select who paid for this expense"),
  splitType: z.enum(["EQUAL", "EXACT", "PERCENTAGE"]),
  expenseDate: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must be YYYY-MM-DD")
    .optional(),
  category: z.enum(EXPENSE_CATEGORIES).optional().default("general"),
  participants: z.array(splitParticipantInputSchema).min(1, "Select at least one participant to split with"),
  offlineSyncId: z.string().trim().min(1).max(128).optional(),
})

export const updateExpenseSchema = createExpenseSchema.extend({
  expenseId: z.string().uuid("Invalid expense ID"),
})

export const deleteExpenseSchema = z.object({
  expenseId: z.string().uuid("Invalid expense ID"),
  groupId: z.string().uuid("Invalid group ID").nullable().optional(),
})

export type ExpenseCategory = (typeof EXPENSE_CATEGORIES)[number]
export type CreateExpenseDTO = z.input<typeof createExpenseSchema>
export type UpdateExpenseDTO = z.input<typeof updateExpenseSchema>
export type DeleteExpenseDTO = z.infer<typeof deleteExpenseSchema>
