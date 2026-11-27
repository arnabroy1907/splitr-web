import React, { InputHTMLAttributes, forwardRef } from "react"
import clsx from "clsx"
import styles from "./input.module.css"

export interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string
  error?: string
  helperText?: string
  leftAddon?: React.ReactNode
  rightAddon?: React.ReactNode
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ className, label, error, helperText, leftAddon, rightAddon, id, ...props }, ref) => {
    const inputId = id || (label ? label.toLowerCase().replace(/\s+/g, "-") : undefined)

    return (
      <div className={styles.wrapper}>
        {label && (
          <label htmlFor={inputId} className={styles.label}>
            {label}
          </label>
        )}
        <div className={clsx(styles.inputContainer, error && styles.hasError)}>
          {leftAddon && <span className={styles.addonLeft}>{leftAddon}</span>}
          <input
            id={inputId}
            ref={ref}
            className={clsx(
              styles.input,
              leftAddon && styles.hasLeftAddon,
              rightAddon && styles.hasRightAddon,
              className,
            )}
            {...props}
          />
          {rightAddon && <span className={styles.addonRight}>{rightAddon}</span>}
        </div>
        {error && <span className={styles.errorText}>{error}</span>}
        {!error && helperText && <span className={styles.helperText}>{helperText}</span>}
      </div>
    )
  },
)

Input.displayName = "Input"
