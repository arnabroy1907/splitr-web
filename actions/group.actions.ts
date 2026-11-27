"use server"

import { revalidatePath } from "next/cache"
import { createClient } from "@/lib/supabase/server"
import { ActionResponse } from "@/actions/auth.actions"
import {
  AddMemberDTO,
  addMemberSchema,
  AddMembersDTO,
  addMembersSchema,
  CreateGroupDTO,
  createGroupSchema,
  RemoveMemberDTO,
  removeMemberSchema,
  UpdateMemberRoleDTO,
  updateMemberRoleSchema,
} from "@/server/dtos/group.dto"
import { GroupService } from "@/server/services/group.service"
import { ProfileDAO, ProfileSummary } from "@/server/daos/profile.dao"

export async function createGroupAction(input: CreateGroupDTO): Promise<ActionResponse<{ groupId: string }>> {
  try {
    const parsed = createGroupSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid group details",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Please sign in to create a group." }
    }

    const group = await GroupService.createGroup(supabase, user.id, parsed.data)
    revalidatePath("/")
    revalidatePath("/groups")

    return { success: true, data: { groupId: group.id } }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to create group"
    return { success: false, error: message }
  }
}

export async function addMemberAction(input: AddMemberDTO): Promise<ActionResponse<{ addedUserName: string }>> {
  try {
    const parsed = addMemberSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid member input",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Authentication required." }
    }

    const result = await GroupService.addMember(supabase, user.id, parsed.data)
    revalidatePath("/groups")
    revalidatePath(`/groups/${parsed.data.groupId}`)

    return { success: true, data: result }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to add member"
    return { success: false, error: message }
  }
}

export async function addMembersAction(input: AddMembersDTO): Promise<ActionResponse<{ addedCount: number }>> {
  try {
    const parsed = addMembersSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid member selection",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Authentication required." }
    }

    const result = await GroupService.addMembers(supabase, user.id, parsed.data)
    revalidatePath("/groups")
    revalidatePath(`/groups/${parsed.data.groupId}`)

    return { success: true, data: result }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to invite members"
    return { success: false, error: message }
  }
}

export async function removeMemberAction(input: RemoveMemberDTO): Promise<ActionResponse> {
  try {
    const parsed = removeMemberSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid request",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Authentication required." }
    }

    await GroupService.removeMember(supabase, user.id, parsed.data)
    revalidatePath("/groups")
    revalidatePath(`/groups/${parsed.data.groupId}`)

    return { success: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to remove member"
    return { success: false, error: message }
  }
}

export async function updateMemberRoleAction(input: UpdateMemberRoleDTO): Promise<ActionResponse> {
  try {
    const parsed = updateMemberRoleSchema.safeParse(input)
    if (!parsed.success) {
      return {
        success: false,
        error: parsed.error.issues[0]?.message || "Invalid role update request",
      }
    }

    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Authentication required." }
    }

    await GroupService.updateMemberRole(supabase, user.id, parsed.data)
    revalidatePath("/groups")
    revalidatePath(`/groups/${parsed.data.groupId}`)

    return { success: true }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Failed to update member role"
    return { success: false, error: message }
  }
}

export async function searchUsersAction(query: string): Promise<ActionResponse<ProfileSummary[]>> {
  try {
    const supabase = await createClient()
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser()

    if (authError || !user) {
      return { success: false, error: "Authentication required." }
    }

    const results = await ProfileDAO.searchUsers(supabase, query, 8)
    return { success: true, data: results }
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : "Search failed"
    return { success: false, error: message }
  }
}
