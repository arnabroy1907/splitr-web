"use client"

import React, { useState, useMemo } from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { User, Mail, Lock, Eye, EyeOff, Check, X, AlertCircle } from "lucide-react"
import { Input } from "@/components/ui/input/input"
import { Button } from "@/components/ui/button/button"
import { registerAction } from "@/actions/auth.actions"
import styles from "./register.module.css"

export default function RegisterPage() {
  const router = useRouter()
  const [fullName, setFullName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const [confirmPassword, setConfirmPassword] = useState("")

  const [showPassword, setShowPassword] = useState(false)
  const [showConfirmPassword, setShowConfirmPassword] = useState(false)

  const [isLoading, setIsLoading] = useState(false)
  const [errorMessage, setErrorMessage] = useState<string | null>(null)

  // Password policy criteria checks
  const policy = useMemo(() => {
    return {
      hasLength: password.length >= 8,
      hasUpper: /[A-Z]/.test(password),
      hasLower: /[a-z]/.test(password),
      hasNumber: /[0-9]/.test(password),
      hasSpecial: /[^a-zA-Z0-9]/.test(password),
    }
  }, [password])

  // Overall strength score (0 to 5)
  const strengthScore = useMemo(() => {
    return Object.values(policy).filter(Boolean).length
  }, [policy])

  const strengthLabel = useMemo(() => {
    if (!password) return ""
    if (strengthScore <= 2) return "Weak"
    if (strengthScore === 3) return "Fair"
    if (strengthScore === 4) return "Good"
    return "Strong"
  }, [password, strengthScore])

  const passwordsMatch = confirmPassword.length > 0 && password === confirmPassword
  const passwordsMismatch = confirmPassword.length > 0 && password !== confirmPassword
  const isFormValid = fullName.trim().length >= 2 && email.includes("@") && strengthScore === 5 && passwordsMatch

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault()
    setErrorMessage(null)

    if (password !== confirmPassword) {
      setErrorMessage("Passwords do not match")
      return
    }

    if (strengthScore < 5) {
      setErrorMessage("Please fulfill all password requirements below")
      return
    }

    setIsLoading(true)

    try {
      const res = await registerAction({
        fullName,
        email,
        password,
        confirmPassword,
      })

      if (!res.success) {
        setErrorMessage(res.error || "Registration failed")
        setIsLoading(false)
        return
      }

      router.push("/")
      router.refresh()
    } catch {
      setErrorMessage("An unexpected error occurred. Please try again.")
      setIsLoading(false)
    }
  }

  return (
    <div className={styles.container}>
      <div className={styles.header}>
        <h1 className={styles.title}>Create an account</h1>
        <p className={styles.subtitle}>Start splitting bills and tracking expenses with friends</p>
      </div>

      {errorMessage && (
        <div className={styles.errorBanner} role="alert">
          <AlertCircle size={18} className={styles.errorIcon} />
          <span>{errorMessage}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className={styles.form}>
        <Input
          label="Full Name"
          type="text"
          placeholder="Arnab Roy"
          required
          value={fullName}
          onChange={e => setFullName(e.target.value)}
          leftAddon={<User size={16} />}
        />

        <Input
          label="Email address"
          type="email"
          placeholder="name@example.com"
          autoComplete="email"
          required
          value={email}
          onChange={e => setEmail(e.target.value)}
          leftAddon={<Mail size={16} />}
        />

        <div className={styles.passwordFieldGroup}>
          <Input
            label="Password"
            type={showPassword ? "text" : "password"}
            placeholder="Min 8 characters"
            autoComplete="new-password"
            required
            value={password}
            onChange={e => setPassword(e.target.value)}
            leftAddon={<Lock size={16} />}
            rightAddon={
              <button
                type="button"
                onClick={() => setShowPassword(!showPassword)}
                className={styles.eyeBtn}
                aria-label={showPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />

          {/* Password Strength Meter */}
          {password.length > 0 && (
            <div className={styles.strengthContainer}>
              <div className={styles.strengthHeader}>
                <span className={styles.strengthTitle}>Password strength:</span>
                <span className={styles[`strengthText_${strengthLabel.toLowerCase()}`]}>{strengthLabel}</span>
              </div>
              <div className={styles.strengthBar}>
                <div
                  className={styles[`strengthFill_${strengthLabel.toLowerCase()}`]}
                  style={{ width: `${(strengthScore / 5) * 100}%` }}
                />
              </div>
            </div>
          )}

          {/* Password Policy Checklist */}
          <div className={styles.policyList}>
            <div className={policy.hasLength ? styles.policyItemSuccess : styles.policyItem}>
              {policy.hasLength ? <Check size={14} /> : <span className={styles.bullet} />}
              <span>At least 8 characters</span>
            </div>
            <div className={policy.hasUpper ? styles.policyItemSuccess : styles.policyItem}>
              {policy.hasUpper ? <Check size={14} /> : <span className={styles.bullet} />}
              <span>One uppercase letter (A-Z)</span>
            </div>
            <div className={policy.hasLower ? styles.policyItemSuccess : styles.policyItem}>
              {policy.hasLower ? <Check size={14} /> : <span className={styles.bullet} />}
              <span>One lowercase letter (a-z)</span>
            </div>
            <div className={policy.hasNumber ? styles.policyItemSuccess : styles.policyItem}>
              {policy.hasNumber ? <Check size={14} /> : <span className={styles.bullet} />}
              <span>One number (0-9)</span>
            </div>
            <div className={policy.hasSpecial ? styles.policyItemSuccess : styles.policyItem}>
              {policy.hasSpecial ? <Check size={14} /> : <span className={styles.bullet} />}
              <span>One special character (!@#$%^&*)</span>
            </div>
          </div>
        </div>

        <div>
          <Input
            label="Confirm Password"
            type={showConfirmPassword ? "text" : "password"}
            placeholder="Re-enter password"
            autoComplete="new-password"
            required
            value={confirmPassword}
            onChange={e => setConfirmPassword(e.target.value)}
            leftAddon={<Lock size={16} />}
            rightAddon={
              <button
                type="button"
                onClick={() => setShowConfirmPassword(!showConfirmPassword)}
                className={styles.eyeBtn}
                aria-label={showConfirmPassword ? "Hide password" : "Show password"}
                tabIndex={-1}
              >
                {showConfirmPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            }
          />
          {passwordsMismatch && (
            <span className={styles.mismatchText}>
              <X size={13} /> Passwords do not match
            </span>
          )}
          {passwordsMatch && (
            <span className={styles.matchText}>
              <Check size={13} /> Passwords match
            </span>
          )}
        </div>

        <Button
          type="submit"
          variant="primary"
          size="lg"
          fullWidth
          isLoading={isLoading}
          disabled={!isFormValid || isLoading}
        >
          Create Account
        </Button>
      </form>

      <div className={styles.footer}>
        <p className={styles.footerText}>
          Already have an account?{" "}
          <Link href="/login" className={styles.link}>
            Sign in
          </Link>
        </p>
      </div>
    </div>
  )
}
