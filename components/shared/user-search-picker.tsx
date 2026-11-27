"use client"

import React, { useEffect, useState } from "react"
import { Search, X, UserPlus, Loader2 } from "lucide-react"
import { Input } from "@/components/ui/input/input"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Skeleton } from "@/components/ui/skeleton/skeleton"
import { searchUsersAction } from "@/actions/group.actions"
import type { ProfileSummary } from "@/server/daos/profile.dao"
import styles from "./user-search-picker.module.css"

interface UserSearchPickerProps {
  label?: string
  placeholder?: string
  mode: "single" | "multi"
  selectedUsers?: ProfileSummary[]
  onAddUser?: (user: ProfileSummary) => void
  onRemoveUser?: (userId: string) => void
  value?: string
  onValueChange?: (val: string) => void
  excludeUserIds?: string[]
  actionLabel?: string
  submittingUserId?: string | null
  disabled?: boolean
  clearOnSelect?: boolean
}

export function UserSearchPicker({
  label = "Find user by name, @username, or email",
  placeholder = "Search e.g. john_doe or splitr_john_doe@maildrop.cc",
  mode,
  selectedUsers = [],
  onAddUser,
  onRemoveUser,
  value,
  onValueChange,
  excludeUserIds = [],
  actionLabel = "Select",
  submittingUserId = null,
  disabled = false,
  clearOnSelect = true,
}: UserSearchPickerProps) {
  const [internalQuery, setInternalQuery] = useState("")
  const query = value !== undefined ? value : internalQuery
  const setQuery = (val: string) => {
    if (onValueChange) onValueChange(val)
    else setInternalQuery(val)
  }

  const [searchOutcome, setSearchOutcome] = useState<{ query: string; results: ProfileSummary[] } | null>(null)
  const [inFlightQuery, setInFlightQuery] = useState<string | null>(null)

  const selectedIds = new Set([...selectedUsers.map(u => u.id), ...excludeUserIds])
  const trimmedQuery = query.trim()
  const isSearchEligible = trimmedQuery.length >= 2

  useEffect(() => {
    if (!isSearchEligible) {
      return
    }

    let cancelled = false
    const timer = setTimeout(async () => {
      setInFlightQuery(trimmedQuery)
      try {
        const res = await searchUsersAction(trimmedQuery)
        if (cancelled) return
        setSearchOutcome({
          query: trimmedQuery,
          results: res.success && res.data ? res.data : [],
        })
      } catch {
        if (!cancelled) {
          setSearchOutcome({ query: trimmedQuery, results: [] })
        }
      } finally {
        if (!cancelled) {
          setInFlightQuery(prev => (prev === trimmedQuery ? null : prev))
        }
      }
    }, 220)

    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [trimmedQuery, isSearchEligible])

  const results = isSearchEligible && searchOutcome?.query === trimmedQuery ? searchOutcome.results : []
  const hasSearched = isSearchEligible && searchOutcome?.query === trimmedQuery
  const isSearching = isSearchEligible && inFlightQuery === trimmedQuery
  const filteredResults = results.filter(u => !selectedIds.has(u.id))

  const handleSelect = (user: ProfileSummary) => {
    if (disabled || submittingUserId) return
    if (onAddUser) {
      onAddUser(user)
    }
    if (clearOnSelect) {
      setQuery("")
      setSearchOutcome(null)
    }
  }

  const showSearchInput = mode === "multi" || selectedUsers.length === 0

  return (
    <div className={styles.container}>
      {showSearchInput ? (
        <Input
          label={label}
          type="text"
          placeholder={placeholder}
          value={query}
          onChange={e => setQuery(e.target.value)}
          leftAddon={<Search size={16} />}
          rightAddon={
            query.length > 0 ? (
              <button
                type="button"
                onClick={() => {
                  setQuery("")
                  setSearchOutcome(null)
                }}
                className={styles.clearBtn}
                aria-label="Clear search"
              >
                <X size={14} />
              </button>
            ) : undefined
          }
        />
      ) : (
        <span className={styles.selectedLabel}>{label}</span>
      )}

      {/* Selected user pill chips (both single & multi modes) */}
      {selectedUsers.length > 0 && (
        <div className={styles.chipsRow}>
          {selectedUsers.map(user => (
            <span key={user.id} className={styles.chip}>
              <Avatar fallbackText={user.full_name} size="sm" className={styles.chipAvatar} />
              <span className={styles.chipName}>
                {user.full_name} <span className={styles.chipHandle}>@{user.username}</span>
              </span>
              {onRemoveUser && (
                <button
                  type="button"
                  onClick={() => onRemoveUser(user.id)}
                  className={styles.chipRemove}
                  aria-label={`Remove ${user.full_name}`}
                >
                  <X size={13} />
                </button>
              )}
            </span>
          ))}
        </div>
      )}

      {/* Search results dropdown with shimmer loading rows */}
      {showSearchInput && query.trim().length >= 2 && (isSearching || filteredResults.length > 0 || hasSearched) && (
        <div className={styles.resultsBox}>
          {isSearching ? (
            [1, 2].map(idx => (
              <div key={idx} className={styles.shimmerRow} aria-hidden="true">
                <div className={styles.resultLeft}>
                  <Skeleton width={32} height={32} circle />
                  <div className={styles.shimmerMeta}>
                    <Skeleton width={120} height={13} />
                    <Skeleton width={85} height={11} />
                  </div>
                </div>
                <Skeleton width={64} height={24} />
              </div>
            ))
          ) : filteredResults.length > 0 ? (
            filteredResults.map(user => {
              const city = user.metadata && typeof user.metadata.city === "string" ? user.metadata.city : null
              const isRowSubmitting = submittingUserId === user.id
              return (
                <button
                  key={user.id}
                  type="button"
                  disabled={disabled || submittingUserId !== null}
                  onClick={() => handleSelect(user)}
                  className={styles.resultRow}
                >
                  <div className={styles.resultLeft}>
                    <Avatar fallbackText={user.full_name} size="sm" src={user.avatar_url} />
                    <div className={styles.resultMeta}>
                      <span className={styles.resultName}>{user.full_name}</span>
                      <span className={styles.resultSub}>
                        @{user.username}
                        {city ? ` • ${city}` : ""}
                      </span>
                    </div>
                  </div>
                  <span className={styles.addBadge}>
                    {isRowSubmitting ? <Loader2 size={14} className={styles.spinner} /> : <UserPlus size={14} />}
                    <span>{isRowSubmitting ? "Adding..." : actionLabel}</span>
                  </span>
                </button>
              )
            })
          ) : (
            <div className={styles.emptySearch}>
              No matching users found — you can still submit an exact email or @username.
            </div>
          )}
        </div>
      )}
    </div>
  )
}
