import { z } from "zod"

export const addFriendSchema = z.object({
  identifier: z.string().trim().min(2, "Enter a username or email address").max(120, "Identifier is too long"),
})

export const removeFriendSchema = z.object({
  friendshipId: z.string().uuid("Invalid friendship ID"),
})

export type AddFriendDTO = z.infer<typeof addFriendSchema>
export type RemoveFriendDTO = z.infer<typeof removeFriendSchema>
