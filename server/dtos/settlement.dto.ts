import { z } from "zod"
import { DEFAULT_CURRENCY } from "@/lib/constants/currencies"

export const recordSettlementSchema = z
  .object({
    groupId: z.string().uuid("Invalid group ID").nullable().optional(),
    payerId: z.string().uuid("Select who made the payment"),
    payeeId: z.string().uuid("Select who received the payment"),
    amountCents: z
      .number()
      .int("Amount must be in whole cents")
      .positive("Settlement amount must be greater than zero")
      .max(100_000_000, "Amount exceeds maximum allowed"),
    currency: z.string().trim().min(3).max(5).optional().default(DEFAULT_CURRENCY),
    settledAt: z.string().optional(),
    notes: z.string().trim().max(300, "Notes cannot exceed 300 characters").optional(),
  })
  .refine(data => data.payerId !== data.payeeId, {
    message: "Payer and payee cannot be the same person.",
    path: ["payeeId"],
  })

export type RecordSettlementDTO = z.input<typeof recordSettlementSchema>
