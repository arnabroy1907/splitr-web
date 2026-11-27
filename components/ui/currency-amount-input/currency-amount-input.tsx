"use client"

import React, { useState } from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { ChevronDown, Check } from "lucide-react"
import clsx from "clsx"
import { SUPPORTED_CURRENCY_LIST, getCurrencySymbol, type SupportedCurrency } from "@/lib/constants/currencies"
import styles from "./currency-amount-input.module.css"

interface CurrencyAmountInputProps {
  id?: string
  label?: string
  currency: SupportedCurrency
  onCurrencyChange: (currency: SupportedCurrency) => void
  value: string
  onValueChange: (value: string) => void
  placeholder?: string
  required?: boolean
  disabled?: boolean
}

export function CurrencyAmountInput({
  id = "expense-amount-input",
  label = "Amount",
  currency,
  onCurrencyChange,
  value,
  onValueChange,
  placeholder = "0.00",
  required = false,
  disabled = false,
}: CurrencyAmountInputProps) {
  const [open, setOpen] = useState(false)
  const symbol = getCurrencySymbol(currency).trim()
  const hasDistinctSymbol = symbol !== currency

  return (
    <div className={styles.wrapper}>
      {label && (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      )}

      <div className={clsx(styles.compoundBox, open && styles.compoundBoxOpen)}>
        <PopoverPrimitive.Root open={open} onOpenChange={setOpen}>
          <PopoverPrimitive.Trigger asChild>
            <button
              type="button"
              disabled={disabled}
              aria-label="Currency"
              aria-expanded={open}
              className={styles.currencyTrigger}
            >
              <span className={styles.currencyBadge}>
                {hasDistinctSymbol && <span className={styles.currencySymbol}>{symbol}</span>}
                <span>{currency}</span>
              </span>
              <ChevronDown size={13} className={clsx(styles.chevron, open && styles.chevronOpen)} aria-hidden="true" />
            </button>
          </PopoverPrimitive.Trigger>

          <PopoverPrimitive.Portal>
            <PopoverPrimitive.Content className={styles.popoverContent} sideOffset={6} align="start">
              <div className={styles.optionsList} role="listbox" aria-label="Select currency">
                {SUPPORTED_CURRENCY_LIST.map(item => {
                  const isSelected = item.code === currency
                  return (
                    <button
                      key={item.code}
                      type="button"
                      role="option"
                      aria-selected={isSelected}
                      onClick={() => {
                        onCurrencyChange(item.code)
                        setOpen(false)
                      }}
                      className={clsx(styles.optionItem, isSelected && styles.optionSelected)}
                    >
                      <span className={styles.optionLeft}>
                        <span className={styles.optionCode}>{item.code}</span>
                        <span className={styles.optionName}>
                          {item.symbol.trim()} · {item.name}
                        </span>
                      </span>
                      {isSelected && <Check size={14} />}
                    </button>
                  )
                })}
              </div>
            </PopoverPrimitive.Content>
          </PopoverPrimitive.Portal>
        </PopoverPrimitive.Root>

        <input
          id={id}
          type="text"
          inputMode="decimal"
          placeholder={placeholder}
          required={required}
          disabled={disabled}
          value={value}
          onChange={e => onValueChange(e.target.value)}
          className={styles.amountInput}
        />
      </div>
    </div>
  )
}
