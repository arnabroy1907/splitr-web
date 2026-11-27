import { z } from "zod"

export const createGroupSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Group name must be at least 2 characters")
    .max(60, "Group name cannot exceed 60 characters"),
  description: z.string().trim().max(240, "Description cannot exceed 240 characters").optional().or(z.literal("")),
  memberIds: z.array(z.string().uuid("Invalid member ID")).optional().default([]),
})

export const addMemberSchema = z.object({
  groupId: z.string().uuid("Invalid group ID"),
  identifier: z.string().trim().min(2, "Enter a username or email address").max(120, "Identifier is too long"),
})

export const addMembersSchema = z
  .object({
    groupId: z.string().uuid("Invalid group ID"),
    memberIds: z.array(z.string().uuid("Invalid user ID")).optional().default([]),
    fallbackIdentifier: z.string().trim().max(120).optional(),
  })
  .refine(
    data => data.memberIds.length > 0 || (data.fallbackIdentifier !== undefined && data.fallbackIdentifier.length >= 2),
    {
      message: "Select at least one user or enter an email / @username",
    },
  )

export const removeMemberSchema = z.object({
  groupId: z.string().uuid("Invalid group ID"),
  userId: z.string().uuid("Invalid user ID"),
})

export const updateMemberRoleSchema = z.object({
  groupId: z.string().uuid("Invalid group ID"),
  userId: z.string().uuid("Invalid user ID"),
  role: z.enum(["admin", "member"]),
})

export type CreateGroupDTO = z.input<typeof createGroupSchema>
export type AddMemberDTO = z.infer<typeof addMemberSchema>
export type AddMembersDTO = z.input<typeof addMembersSchema>
export type RemoveMemberDTO = z.infer<typeof removeMemberSchema>
export type UpdateMemberRoleDTO = z.infer<typeof updateMemberRoleSchema>
