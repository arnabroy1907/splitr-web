"use client"

import React, { useMemo, useState } from "react"
import * as PopoverPrimitive from "@radix-ui/react-popover"
import { Calendar as CalendarIcon, ChevronLeft, ChevronRight } from "lucide-react"
import clsx from "clsx"
import styles from "./date-picker.module.css"

interface DatePickerProps {
  id?: string
  label?: string
  value: string // YYYY-MM-DD
  onValueChange: (value: string) => void
  disabled?: boolean
}

const WEEKDAYS = ["Su", "Mo", "Tu", "We", "Th", "Fr", "Sa"] as const
const MONTHS = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const

function parseIsoDate(iso: string): Date {
  const parts = iso.split("-").map(Number)
  if (parts.length === 3 && !parts.some(Number.isNaN)) {
    return new Date(parts[0], parts[1] - 1, parts[2])
  }
  return new Date()
}

function toIsoDate(date: Date): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, "0")
  const d = String(date.getDate()).padStart(2, "0")
  return `${y}-${m}-${d}`
}

function formatDisplayDate(iso: string): string {
  const date = parseIsoDate(iso)
  return date.toLocaleDateString("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
  })
}

export function DatePicker({ id, label, value, onValueChange, disabled = false }: DatePickerProps) {
  const [open, setOpen] = useState(false)

  const selectedDate = useMemo(() => parseIsoDate(value), [value])
  const [viewYear, setViewYear] = useState(selectedDate.getFullYear())
  const [viewMonth, setViewMonth] = useState(selectedDate.getMonth())

  const todayIso = useMemo(() => toIsoDate(new Date()), [])

  const handleOpenChange = (nextOpen: boolean) => {
    setOpen(nextOpen)
    if (nextOpen) {
      const current = parseIsoDate(value)
      setViewYear(current.getFullYear())
      setViewMonth(current.getMonth())
    }
  }

  const prevMonth = () => {
    if (viewMonth === 0) {
      setViewMonth(11)
      setViewYear(y => y - 1)
    } else {
      setViewMonth(m => m - 1)
    }
  }

  const nextMonth = () => {
    if (viewMonth === 11) {
      setViewMonth(0)
      setViewYear(y => y + 1)
    } else {
      setViewMonth(m => m + 1)
    }
  }

  const calendarDays = useMemo(() => {
    const firstDayOfMonth = new Date(viewYear, viewMonth, 1).getDay()
    const daysInMonth = new Date(viewYear, viewMonth + 1, 0).getDate()
    const daysInPrevMonth = new Date(viewYear, viewMonth, 0).getDate()

    const cells: { iso: string; day: number; inCurrentMonth: boolean }[] = []

    // Leading days from previous month
    for (let i = firstDayOfMonth - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i
      const dateObj = new Date(viewYear, viewMonth - 1, d)
      cells.push({
        iso: toIsoDate(dateObj),
        day: d,
        inCurrentMonth: false,
      })
    }

    // Current month days
    for (let d = 1; d <= daysInMonth; d++) {
      const dateObj = new Date(viewYear, viewMonth, d)
      cells.push({
        iso: toIsoDate(dateObj),
        day: d,
        inCurrentMonth: true,
      })
    }

    // Trailing days to complete 6 rows (42 cells) or clean week
    const remaining = (7 - (cells.length % 7)) % 7
    for (let d = 1; d <= remaining; d++) {
      const dateObj = new Date(viewYear, viewMonth + 1, d)
      cells.push({
        iso: toIsoDate(dateObj),
        day: d,
        inCurrentMonth: false,
      })
    }

    return cells
  }, [viewYear, viewMonth])

  const handleSelectDate = (iso: string) => {
    onValueChange(iso)
    setOpen(false)
  }

  return (
    <div className={styles.wrapper}>
      {label && (
        <label htmlFor={id} className={styles.label}>
          {label}
        </label>
      )}

      <PopoverPrimitive.Root open={open} onOpenChange={handleOpenChange}>
        <PopoverPrimitive.Trigger asChild>
          <button
            id={id}
            type="button"
            disabled={disabled}
            aria-expanded={open}
            className={clsx(styles.trigger, open && styles.triggerOpen)}
          >
            <span className={styles.triggerLeft}>
              <CalendarIcon size={15} className={styles.calIcon} />
              <span className={styles.valueText}>{formatDisplayDate(value)}</span>
            </span>
          </button>
        </PopoverPrimitive.Trigger>

        <PopoverPrimitive.Portal>
          <PopoverPrimitive.Content className={styles.popover} sideOffset={6} align="end">
            <div className={styles.calHeader}>
              <span className={styles.monthLabel}>
                {MONTHS[viewMonth]} {viewYear}
              </span>
              <div className={styles.navArrows}>
                <button type="button" onClick={prevMonth} className={styles.navBtn} aria-label="Previous month">
                  <ChevronLeft size={16} />
                </button>
                <button type="button" onClick={nextMonth} className={styles.navBtn} aria-label="Next month">
                  <ChevronRight size={16} />
                </button>
              </div>
            </div>

            <div className={styles.weekdaysGrid}>
              {WEEKDAYS.map(day => (
                <span key={day} className={styles.weekday}>
                  {day}
                </span>
              ))}
            </div>

            <div className={styles.daysGrid}>
              {calendarDays.map(cell => {
                const isSelected = cell.iso === value
                const isToday = cell.iso === todayIso
                return (
                  <button
                    key={cell.iso}
                    type="button"
                    onClick={() => handleSelectDate(cell.iso)}
                    className={clsx(
                      styles.dayBtn,
                      !cell.inCurrentMonth && styles.dayOutside,
                      isToday && !isSelected && styles.dayToday,
                      isSelected && styles.daySelected,
                    )}
                  >
                    {cell.day}
                  </button>
                )
              })}
            </div>

            <div className={styles.calFooter}>
              <button type="button" onClick={() => handleSelectDate(todayIso)} className={styles.todayBtn}>
                Today
              </button>
            </div>
          </PopoverPrimitive.Content>
        </PopoverPrimitive.Portal>
      </PopoverPrimitive.Root>
    </div>
  )
}
