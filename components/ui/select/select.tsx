"use client"

import React, { useState } from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { ChevronDown, Check } from "lucide-react"
import clsx from "clsx"
import styles from "./select.module.css"

export interface SelectOption {
  value: string
  label: string
  sublabel?: string
}

interface SelectProps {
  id?: string
  label?: string
  value: string
  onValueChange: (value: string) => void
  options: SelectOption[]
  placeholder?: string
  disabled?: boolean
  className?: string
}

export function Select({
  id,
  label,
  value,
  onValueChange,
  options,
  placeholder = "Select an option",
  disabled = false,
  className,
}: SelectProps) {
  const [open, setOpen] = useState(false)
  const selectedOption = options.find(opt => opt.value === value)

  const handleSelect = (nextValue: string) => {
    onValueChange(nextValue)
    setOpen(false)
  }

  return (
    <div className={clsx(styles.wrapper, className)}>
      {label && (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      )}

      <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
        <PopoverPrimitive.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-expanded={open}
            className={clsx(styles.trigger, open && styles.triggerOpen)}
          >
            <span className={selectedOption ? styles.valueText : styles.placeholderText}>
              {selectedOption ? selectedOption.label : placeholder}
            </span>
            <ChevronDown size={16} className={clsx(styles.chevron, open && styles.chevronOpen)} aria-hidden="true" />
          </button>
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content className={styles.content} sideOffset={6} align="start">
            <div className={styles.optionsList} role="listbox">
              {options.map(opt => {
                const isSelected = opt.value === value
                return (
                  <button
                    key={opt.value}
                    type="button"
                    role="option"
                    aria-selected={isSelected}
                    onClick={() => handleSelect(opt.value)}
                    className={clsx(styles.optionItem, isSelected && styles.optionSelected)}
                  >
                    <div className={styles.optionTextWrap}>
                      <span className={styles.optionLabel}>{opt.label}</span>
                      {opt.sublabel && <span className={styles.optionSublabel}>{opt.sublabel}</span>}
                    </div>
                    {isSelected && <Check size={15} className={styles.checkIcon} />}
                  </button>
                )
              })}
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </div>
  )
}
