"use client"

import React, { useEffect, useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { UserCog, ShieldCheck, Users, UserCheck, AlertCircle, CheckCircle2, Eye, EyeOff } from "lucide-react"
import { Avatar } from "@/components/ui/avatar/avatar"
import { Button } from "@/components/ui/button/button"
import { Card, CardContent } from "@/components/ui/card/card"
import { Input } from "@/components/ui/input/input"
import { Select } from "@/components/ui/select/select"
import {
  DEFAULT_CURRENCY,
  SUPPORTED_CURRENCIES,
  SUPPORTED_CURRENCY_LIST,
  SupportedCurrency,
} from "@/lib/constants/currencies"
import { changePasswordAction, updateProfileAction } from "@/actions/profile.actions"
import type { ProfileRow } from "@/server/daos/profile.dao"
import styles from "./profile-settings.module.css"

interface ProfileSettingsViewProps {
  email: string
  createdAt: string
  profile: ProfileRow
  groupCount: number
  friendCount: number
}

const CURRENCY_OPTIONS = SUPPORTED_CURRENCY_LIST.map(c => ({
  value: c.code,
  label: `${c.code} (${c.symbol.trim()}) — ${c.name}`,
}))

export function ProfileSettingsView({ email, createdAt, profile, groupCount, friendCount }: ProfileSettingsViewProps) {
  const router = useRouter()

  const initialCurrency = SUPPORTED_CURRENCIES.includes(profile.metadata?.preferred_currency as SupportedCurrency)
    ? (profile.metadata.preferred_currency as SupportedCurrency)
    : DEFAULT_CURRENCY

  const [fullName, setFullName] = useState(profile.full_name)
  const [username, setUsername] = useState(profile.username)
  const [city, setCity] = useState(typeof profile.metadata?.city === "string" ? profile.metadata.city : "")
  const [occupation, setOccupation] = useState(
    typeof profile.metadata?.occupation === "string" ? profile.metadata.occupation : "",
  )
  const [preferredCurrency, setPreferredCurrency] = useState<SupportedCurrency>(initialCurrency)
  const [bio, setBio] = useState(typeof profile.metadata?.bio === "string" ? profile.metadata.bio : "")

  const [profileSaving, setProfileSaving] = useState(false)
  const [isPending, startTransition] = useTransition()
  const [awaitingRefresh, setAwaitingRefresh] = useState(false)
  const [profileError, setProfileError] = useState<string | null>(null)
  const [profileSuccess, setProfileSuccess] = useState<string | null>(null)

  const [currentPassword, setCurrentPassword] = useState("")
  const [newPassword, setNewPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")
  const [showCurrentPassword, setShowCurrentPassword] = useState(false)
  const [showNewPassword, setShowNewPassword] = useState(false)
  const [passwordSaving, setPasswordSaving] = useState(false)
  const [passwordError, setPasswordError] = useState<string | null>(null)
  const [passwordSuccess, setPasswordSuccess] = useState<string | null>(null)

  useEffect(() => {
    if (!awaitingRefresh || isPending) return
    const frameId = requestAnimationFrame(() => {
      setAwaitingRefresh(false)
      setProfileSaving(false)
      setProfileSuccess("Profile updated successfully.")
    })
    return () => cancelAnimationFrame(frameId)
  }, [awaitingRefresh, isPending])

  const handleProfileSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setProfileError(null)
    setProfileSuccess(null)

    if (fullName.trim().length < 2) {
      setProfileError("Full name must be at least 2 characters.")
      return
    }
    if (!/^[a-z0-9_]{3,30}$/.test(username.trim().toLowerCase())) {
      setProfileError("Username must be 3–30 characters using lowercase letters, numbers, or underscores.")
      return
    }

    setProfileSaving(true)
    try {
      const res = await updateProfileAction({
        fullName: fullName.trim(),
        username: username.trim().toLowerCase(),
        city: city.trim(),
        occupation: occupation.trim(),
        preferredCurrency,
        bio: bio.trim(),
      })

      if (!res.success) {
        setProfileError(res.error || "Could not update profile.")
        setProfileSaving(false)
        return
      }

      setAwaitingRefresh(true)
      startTransition(() => {
        router.refresh()
      })
    } catch {
      setProfileError("Failed to update profile. Please try again.")
      setProfileSaving(false)
    }
  }

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setPasswordError(null)
    setPasswordSuccess(null)

    if (!currentPassword) {
      setPasswordError("Enter your current password.")
      return
    }
    if (newPassword !== confirmPassword) {
      setPasswordError("New passwords do not match.")
      return
    }

    setPasswordSaving(true)
    try {
      const res = await changePasswordAction({
        currentPassword,
        newPassword,
        confirmPassword,
      })

      if (!res.success) {
        setPasswordError(res.error || "Could not update password.")
        setPasswordSaving(false)
        return
      }

      setCurrentPassword("")
      setNewPassword("")
      setConfirmPassword("")
      setPasswordSuccess("Password updated successfully.")
      setPasswordSaving(false)
    } catch {
      setPasswordError("Failed to update password. Please try again.")
      setPasswordSaving(false)
    }
  }

  const isProfileBusy = profileSaving || isPending || awaitingRefresh

  return (
    <div className={styles.page}>
      <header className={styles.header}>
        <h1 className={styles.title}>My Account</h1>
        <p className={styles.subtitle}>Manage your public identity, profile details, and password.</p>
      </header>

      {/* Summary Banner Card */}
      <Card className={styles.heroCard}>
        <CardContent className={styles.heroRow}>
          <div className={styles.identityGroup}>
            <Avatar fallbackText={profile.full_name} src={profile.avatar_url} size="lg" />
            <div className={styles.identityMeta}>
              <span className={styles.displayName}>{profile.full_name}</span>
              <span className={styles.handleEmail}>
                @{profile.username} • {email}
              </span>
              <span className={styles.memberSince}>Member since {createdAt.slice(0, 10)}</span>
            </div>
          </div>

          <div className={styles.statsRow}>
            <span className={styles.statPill}>
              <Users size={14} />
              <span>
                {groupCount} {groupCount === 1 ? "group" : "groups"}
              </span>
            </span>
            <span className={styles.statPill}>
              <UserCheck size={14} />
              <span>
                {friendCount} {friendCount === 1 ? "friend" : "friends"}
              </span>
            </span>
          </div>
        </CardContent>
      </Card>

      <div className={styles.grid}>
        {/* Profile Details Form */}
        <Card className={styles.sectionCard}>
          <CardContent>
            <div className={styles.sectionTitleRow}>
              <UserCog size={18} className={styles.sectionIcon} />
              <h2 className={styles.sectionTitle}>Profile Details</h2>
            </div>
            <p className={styles.sectionDesc}>How friends and group members find and recognize you on Splitr.</p>

            <form onSubmit={handleProfileSubmit} className={styles.form} noValidate>
              {profileError && (
                <div className={styles.errorBanner} role="alert">
                  <AlertCircle size={16} />
                  <span>{profileError}</span>
                </div>
              )}
              {profileSuccess && (
                <div className={styles.successBanner} role="status">
                  <CheckCircle2 size={16} />
                  <span>{profileSuccess}</span>
                </div>
              )}

              <Input
                id="profile-email"
                label="Email address"
                type="email"
                value={email}
                disabled
                helperText="Account email is tied to authentication and cannot be modified."
              />

              <div className={styles.twoCol}>
                <Input
                  id="profile-full-name"
                  label="Full Name"
                  type="text"
                  value={fullName}
                  onChange={e => setFullName(e.target.value)}
                  maxLength={50}
                  required
                />
                <Input
                  id="profile-username"
                  label="Username"
                  type="text"
                  value={username}
                  onChange={e => setUsername(e.target.value.toLowerCase())}
                  maxLength={30}
                  helperText="Lowercase letters, numbers & _"
                  required
                />
              </div>

              <div className={styles.twoCol}>
                <Input
                  id="profile-city"
                  label="City (optional)"
                  type="text"
                  placeholder="e.g. San Francisco"
                  value={city}
                  onChange={e => setCity(e.target.value)}
                  maxLength={60}
                />
                <Input
                  id="profile-occupation"
                  label="Occupation (optional)"
                  type="text"
                  placeholder="e.g. Product Designer"
                  value={occupation}
                  onChange={e => setOccupation(e.target.value)}
                  maxLength={60}
                />
              </div>

              <Select
                id="profile-currency"
                label="Preferred Currency"
                value={preferredCurrency}
                onValueChange={val => setPreferredCurrency(val as SupportedCurrency)}
                options={CURRENCY_OPTIONS}
              />

              <div className={styles.textareaGroup}>
                <label htmlFor="profile-bio" className={styles.label}>
                  Bio (optional)
                </label>
                <textarea
                  id="profile-bio"
                  placeholder="Short note about yourself..."
                  value={bio}
                  onChange={e => setBio(e.target.value)}
                  maxLength={240}
                  className={styles.textarea}
                />
              </div>

              <div className={styles.actionsEnd}>
                <Button type="submit" variant="primary" size="md" isLoading={isProfileBusy}>
                  Save Profile
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        {/* Password / Security Form */}
        <Card className={styles.sectionCard}>
          <CardContent>
            <div className={styles.sectionTitleRow}>
              <ShieldCheck size={18} className={styles.sectionIcon} />
              <h2 className={styles.sectionTitle}>Security</h2>
            </div>
            <p className={styles.sectionDesc}>Update your password to keep your Splitr account protected.</p>

            <form onSubmit={handlePasswordSubmit} className={styles.form} noValidate>
              {passwordError && (
                <div className={styles.errorBanner} role="alert">
                  <AlertCircle size={16} />
                  <span>{passwordError}</span>
                </div>
              )}
              {passwordSuccess && (
                <div className={styles.successBanner} role="status">
                  <CheckCircle2 size={16} />
                  <span>{passwordSuccess}</span>
                </div>
              )}

              <Input
                id="current-password"
                label="Current Password"
                type={showCurrentPassword ? "text" : "password"}
                value={currentPassword}
                onChange={e => setCurrentPassword(e.target.value)}
                autoComplete="current-password"
                rightAddon={
                  <button
                    type="button"
                    onClick={() => setShowCurrentPassword(v => !v)}
                    className={styles.eyeToggle}
                    aria-label={showCurrentPassword ? "Hide current password" : "Show current password"}
                  >
                    {showCurrentPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                required
              />

              <Input
                id="new-password"
                label="New Password"
                type={showNewPassword ? "text" : "password"}
                value={newPassword}
                onChange={e => setNewPassword(e.target.value)}
                autoComplete="new-password"
                rightAddon={
                  <button
                    type="button"
                    onClick={() => setShowNewPassword(v => !v)}
                    className={styles.eyeToggle}
                    aria-label={showNewPassword ? "Hide new password" : "Show new password"}
                  >
                    {showNewPassword ? <EyeOff size={16} /> : <Eye size={16} />}
                  </button>
                }
                required
              />

              <Input
                id="confirm-new-password"
                label="Confirm New Password"
                type={showNewPassword ? "text" : "password"}
                value={confirmPassword}
                onChange={e => setConfirmPassword(e.target.value)}
                autoComplete="new-password"
                required
              />

              <p className={styles.policyHint}>
                Must be at least 8 characters and include uppercase, lowercase, a number, and a special character.
              </p>

              <div className={styles.actionsEnd}>
                <Button type="submit" variant="secondary" size="md" isLoading={passwordSaving}>
                  Update Password
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
