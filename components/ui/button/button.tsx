import React, { ButtonHTMLAttributes, forwardRef } from "react"
import clsx from "clsx"
import styles from "./button.module.css"

export interface ButtonProps extends ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: "primary" | "secondary" | "outline" | "ghost" | "danger"
  size?: "sm" | "md" | "lg"
  fullWidth?: boolean
  isLoading?: boolean
}

export const Button = forwardRef<HTMLButtonElement, ButtonProps>(
  (
    { className, children, variant = "primary", size = "md", fullWidth = false, isLoading = false, disabled, ...props },
    ref,
  ) => {
    return (
      <button
        ref={ref}
        disabled={disabled || isLoading}
        className={clsx(
          styles.button,
          styles[variant],
          styles[size],
          fullWidth && styles.fullWidth,
          isLoading && styles.loading,
          className,
        )}
        {...props}
      >
        {isLoading && <span className={styles.spinner} />}
        <span className={clsx(styles.content, isLoading && styles.hiddenContent)}>{children}</span>
      </button>
    )
  },
)

Button.displayName = "Button"
