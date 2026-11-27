import { SupabaseClient } from "@supabase/supabase-js"
import { Database } from "@/types/database"
import {
  AddMemberDTO,
  AddMembersDTO,
  CreateGroupDTO,
  RemoveMemberDTO,
  UpdateMemberRoleDTO,
} from "@/server/dtos/group.dto"
import { GroupDAO, GroupRow, GroupWithMembersSummary } from "@/server/daos/group.dao"
import { ProfileDAO } from "@/server/daos/profile.dao"

export interface GroupDetailResult {
  group: GroupWithMembersSummary
  currentUserRole: "admin" | "member"
}

export class GroupService {
  /**
   * Returns all groups the authenticated user is a member of.
   */
  static async listUserGroups(supabase: SupabaseClient<Database>, userId: string): Promise<GroupWithMembersSummary[]> {
    return GroupDAO.getGroupsForUser(supabase, userId)
  }

  /**
   * Fetches group details and roster if the requesting user is a member.
   */
  static async getGroupDetail(
    supabase: SupabaseClient<Database>,
    groupId: string,
    requestingUserId: string,
  ): Promise<GroupDetailResult | null> {
    const group = await GroupDAO.getGroupById(supabase, groupId)
    if (!group) return null

    const membership = group.members.find(m => m.user_id === requestingUserId)
    if (!membership) {
      return null
    }

    return {
      group,
      currentUserRole: membership.role,
    }
  }

  /**
   * Creates a new group, registers the creator as admin, and optionally adds initial members.
   */
  static async createGroup(
    supabase: SupabaseClient<Database>,
    creatorId: string,
    dto: CreateGroupDTO,
  ): Promise<GroupRow> {
    const group = await GroupDAO.createGroup(supabase, {
      name: dto.name,
      description: dto.description ? dto.description : null,
      createdBy: creatorId,
    })

    const uniqueOtherMemberIds = Array.from(new Set((dto.memberIds || []).filter(id => id !== creatorId)))

    const rosterRows: { group_id: string; user_id: string; role: "admin" | "member" }[] = [
      { group_id: group.id, user_id: creatorId, role: "admin" },
      ...uniqueOtherMemberIds.map(memberId => ({
        group_id: group.id,
        user_id: memberId,
        role: "member" as const,
      })),
    ]

    await GroupDAO.addMembersBatch(supabase, rosterRows)
    return group
  }

  /**
   * Adds a new member to an existing group by email or @username.
   */
  static async addMember(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: AddMemberDTO,
  ): Promise<{ addedUserName: string }> {
    const requesterMembership = await GroupDAO.getMembership(supabase, dto.groupId, requestingUserId)
    if (!requesterMembership) {
      throw new Error("You are not a member of this group.")
    }
    if (requesterMembership.role !== "admin") {
      throw new Error("Only group admins can invite new members.")
    }

    const targetProfile = await ProfileDAO.findByEmailOrUsername(supabase, dto.identifier)
    if (!targetProfile) {
      throw new Error(`No Splitr user found matching "${dto.identifier}". Ask them to sign up first.`)
    }

    const existingMembership = await GroupDAO.getMembership(supabase, dto.groupId, targetProfile.id)
    if (existingMembership) {
      throw new Error(`${targetProfile.full_name} (@${targetProfile.username}) is already in this group.`)
    }

    await GroupDAO.addMember(supabase, {
      groupId: dto.groupId,
      userId: targetProfile.id,
      role: "member",
    })

    return { addedUserName: targetProfile.full_name }
  }

  /**
   * Batch-adds one or more selected users (and/or a typed email/@username) to an existing group.
   */
  static async addMembers(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: AddMembersDTO,
  ): Promise<{ addedCount: number }> {
    const group = await GroupDAO.getGroupById(supabase, dto.groupId)
    if (!group) {
      throw new Error("Group not found.")
    }

    const requesterMembership = group.members.find(m => m.user_id === requestingUserId)
    if (!requesterMembership) {
      throw new Error("You are not a member of this group.")
    }
    if (requesterMembership.role !== "admin") {
      throw new Error("Only group admins can invite new members.")
    }

    const existingMemberIds = new Set(group.members.map(m => m.user_id))
    const candidateIds = new Set<string>(dto.memberIds || [])

    if (dto.fallbackIdentifier && dto.fallbackIdentifier.trim().length >= 2) {
      const resolved = await ProfileDAO.findByEmailOrUsername(supabase, dto.fallbackIdentifier.trim())
      if (!resolved) {
        throw new Error(`No Splitr user found matching "${dto.fallbackIdentifier.trim()}".`)
      }
      candidateIds.add(resolved.id)
    }

    const idsToInsert = Array.from(candidateIds).filter(id => !existingMemberIds.has(id))
    if (idsToInsert.length === 0) {
      throw new Error("Selected users are already members of this group.")
    }

    await GroupDAO.addMembersBatch(
      supabase,
      idsToInsert.map(userId => ({
        group_id: dto.groupId,
        user_id: userId,
        role: "member" as const,
      })),
    )

    return { addedCount: idsToInsert.length }
  }

  /**
   * Removes a member from a group (allowed for group admins or self-removal).
   */
  static async removeMember(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: RemoveMemberDTO,
  ): Promise<void> {
    const group = await GroupDAO.getGroupById(supabase, dto.groupId)
    if (!group) {
      throw new Error("Group not found.")
    }

    const requester = group.members.find(m => m.user_id === requestingUserId)
    if (!requester) {
      throw new Error("You are not a member of this group.")
    }

    const target = group.members.find(m => m.user_id === dto.userId)
    if (!target) {
      throw new Error("Member not found in this group.")
    }

    const isSelf = requestingUserId === dto.userId
    if (!isSelf && requester.role !== "admin") {
      throw new Error("Only group admins can remove other members.")
    }

    if (target.role === "admin") {
      const otherAdmins = group.members.filter(m => m.role === "admin" && m.user_id !== dto.userId)
      if (otherAdmins.length === 0 && group.members.length > 1) {
        throw new Error("You are the sole admin of this group. Remove other members first before leaving.")
      }
    }

    await GroupDAO.removeMember(supabase, dto.groupId, dto.userId)
  }

  /**
   * Promotes or updates a member's role (only permitted for existing group admins).
   */
  static async updateMemberRole(
    supabase: SupabaseClient<Database>,
    requestingUserId: string,
    dto: UpdateMemberRoleDTO,
  ): Promise<void> {
    const group = await GroupDAO.getGroupById(supabase, dto.groupId)
    if (!group) {
      throw new Error("Group not found.")
    }

    const requester = group.members.find(m => m.user_id === requestingUserId)
    if (!requester || requester.role !== "admin") {
      throw new Error("Only group admins can change member roles.")
    }

    const target = group.members.find(m => m.user_id === dto.userId)
    if (!target) {
      throw new Error("Member not found in this group.")
    }

    if (target.role === dto.role) {
      return
    }

    if (target.role === "admin" && dto.role === "member") {
      const otherAdmins = group.members.filter(m => m.role === "admin" && m.user_id !== dto.userId)
      if (otherAdmins.length === 0) {
        throw new Error("Group must have at least one admin.")
      }
    }

    await GroupDAO.updateMemberRole(supabase, {
      groupId: dto.groupId,
      userId: dto.userId,
      role: dto.role,
    })
  }
}
