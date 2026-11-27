"use client"

import React from "react"
import * as DialogPrimitive from "@radix-ui/react-dialog"
import { X } from "lucide-react"
import clsx from "clsx"
import styles from "./dialog.module.css"

export const Dialog = DialogPrimitive.Root
export const DialogTrigger = DialogPrimitive.Trigger
export const DialogClose = DialogPrimitive.Close

export function DialogContent({
  children,
  className,
  title,
  description,
  ...props
}: DialogPrimitive.DialogContentProps & {
  title?: string
  description?: string
}) {
  return (
    <DialogPrimitive.Portal>
      <DialogPrimitive.Overlay className={styles.overlay} />
      <DialogPrimitive.Content className={clsx(styles.content, className)} {...props}>
        {/* Mobile drag handle indicator */}
        <div className={styles.dragHandle} aria-hidden="true" />

        <div className={styles.header}>
          {title && <DialogPrimitive.Title className={styles.title}>{title}</DialogPrimitive.Title>}
          {description && (
            <DialogPrimitive.Description className={styles.description}>{description}</DialogPrimitive.Description>
          )}
          <DialogPrimitive.Close className={styles.closeButton} aria-label="Close">
            <X size={18} />
          </DialogPrimitive.Close>
        </div>

        <div className={styles.body}>{children}</div>
      </DialogPrimitive.Content>
    </DialogPrimitive.Portal>
  )
}

export function DialogFooter({ children, className }: { children: React.ReactNode; className?: string }) {
  return <div className={clsx(styles.footer, className)}>{children}</div>
}
