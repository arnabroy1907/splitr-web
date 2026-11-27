"use client"

import { create } from "zustand"
import { SplitMode, parseDollarsToCents } from "@/lib/algorithms/split-calculator"
import { DEFAULT_CURRENCY, normalizeSupportedCurrency, type SupportedCurrency } from "@/lib/constants/currencies"
import { ExpenseCategory } from "@/server/dtos/expense.dto"
import type { ExpenseWithDetails } from "@/server/daos/expense.dao"

export interface ExpenseStoreState {
  description: string
  amountText: string
  currency: SupportedCurrency
  category: ExpenseCategory
  expenseDate: string
  paidById: string
  splitType: SplitMode
  selectedParticipantIds: string[]
  exactInputs: Record<string, string>
  percentInputs: Record<string, string>

  initDraft: (participantIds: string[], defaultPayerId: string, defaultCurrency?: string) => void
  initFromExpense: (expense: ExpenseWithDetails, rosterUserIds: string[]) => void
  syncParticipants: (participantIds: string[], defaultPayerId: string, defaultCurrency?: string) => void
  setDescription: (description: string) => void
  setAmountText: (amountText: string) => void
  setCurrency: (currency: SupportedCurrency) => void
  setCategory: (category: ExpenseCategory) => void
  setExpenseDate: (expenseDate: string) => void
  setPaidById: (paidById: string) => void
  setSplitType: (splitType: SplitMode) => void
  toggleParticipant: (userId: string) => void
  setExactInput: (userId: string, value: string) => void
  setPercentInput: (userId: string, value: string) => void
  splitEvenlyIntoInputs: () => void
  reset: () => void
}

const getTodayIso = () => new Date().toISOString().slice(0, 10)

function buildEvenPercentages(participantIds: string[]): Record<string, string> {
  const count = participantIds.length
  const basePct = count > 0 ? (100 / count).toFixed(2) : "0"
  const percentInputs: Record<string, string> = {}
  let runningPct = 0

  participantIds.forEach((id, idx) => {
    if (idx === count - 1 && count > 0) {
      percentInputs[id] = (100 - runningPct).toFixed(2)
    } else {
      percentInputs[id] = basePct
      runningPct += Number(basePct)
    }
  })

  return percentInputs
}

const INITIAL_STATE = {
  description: "",
  amountText: "",
  currency: DEFAULT_CURRENCY as SupportedCurrency,
  category: "general" as ExpenseCategory,
  expenseDate: getTodayIso(),
  paidById: "",
  splitType: "EQUAL" as SplitMode,
  selectedParticipantIds: [] as string[],
  exactInputs: {} as Record<string, string>,
  percentInputs: {} as Record<string, string>,
}

export const useExpenseStore = create<ExpenseStoreState>((set, get) => ({
  ...INITIAL_STATE,

  initDraft: (participantIds, defaultPayerId, defaultCurrency = DEFAULT_CURRENCY) => {
    set({
      ...INITIAL_STATE,
      currency: normalizeSupportedCurrency(defaultCurrency),
      expenseDate: getTodayIso(),
      paidById: defaultPayerId,
      selectedParticipantIds: [...participantIds],
      exactInputs: {},
      percentInputs: buildEvenPercentages(participantIds),
    })
  },

  initFromExpense: (expense, rosterUserIds) => {
    const splitParticipantIds = expense.splits.map(s => s.user_id).filter(id => rosterUserIds.includes(id))
    const selected = splitParticipantIds.length > 0 ? splitParticipantIds : [...rosterUserIds]

    const exactInputs: Record<string, string> = {}
    for (const s of expense.splits) {
      exactInputs[s.user_id] = (s.amount_owed_cents / 100).toFixed(2)
    }

    let percentInputs: Record<string, string>
    if (expense.split_type === "PERCENTAGE") {
      percentInputs = {}
      for (const s of expense.splits) {
        percentInputs[s.user_id] = s.split_value !== null ? String(s.split_value) : "0"
      }
    } else {
      percentInputs = buildEvenPercentages(selected)
    }

    set({
      description: expense.description,
      amountText: (expense.amount_cents / 100).toFixed(2),
      currency: normalizeSupportedCurrency(expense.currency),
      category: (expense.category as ExpenseCategory) || "general",
      expenseDate: expense.expense_date,
      paidById: expense.paid_by,
      splitType: expense.split_type,
      selectedParticipantIds: selected,
      exactInputs,
      percentInputs,
    })
  },

  syncParticipants: (participantIds, defaultPayerId, defaultCurrency) =>
    set(state => {
      const nextPaidBy = participantIds.includes(state.paidById) ? state.paidById : defaultPayerId

      return {
        paidById: nextPaidBy,
        currency:
          state.description || state.amountText
            ? state.currency
            : defaultCurrency
              ? normalizeSupportedCurrency(defaultCurrency)
              : state.currency,
        selectedParticipantIds: [...participantIds],
        exactInputs: {},
        percentInputs: buildEvenPercentages(participantIds),
      }
    }),

  setDescription: description => set({ description }),
  setAmountText: amountText => set({ amountText }),
  setCurrency: currency => set({ currency }),
  setCategory: category => set({ category }),
  setExpenseDate: expenseDate => set({ expenseDate }),
  setPaidById: paidById => set({ paidById }),
  setSplitType: splitType => set({ splitType }),

  toggleParticipant: userId =>
    set(state => {
      const exists = state.selectedParticipantIds.includes(userId)
      if (exists && state.selectedParticipantIds.length === 1) {
        return state
      }
      const next = exists
        ? state.selectedParticipantIds.filter(id => id !== userId)
        : [...state.selectedParticipantIds, userId]
      return { selectedParticipantIds: next }
    }),

  setExactInput: (userId, value) =>
    set(state => ({
      exactInputs: { ...state.exactInputs, [userId]: value },
    })),

  setPercentInput: (userId, value) =>
    set(state => ({
      percentInputs: { ...state.percentInputs, [userId]: value },
    })),

  splitEvenlyIntoInputs: () => {
    const { selectedParticipantIds, amountText, splitType } = get()
    const count = selectedParticipantIds.length
    if (count === 0) return

    if (splitType === "EXACT") {
      const totalCents = parseDollarsToCents(amountText)
      if (!totalCents || totalCents <= 0) return

      const base = Math.floor(totalCents / count)
      const rem = totalCents % count
      const nextExact: Record<string, string> = {}

      selectedParticipantIds.forEach((id, idx) => {
        const cents = base + (idx < rem ? 1 : 0)
        nextExact[id] = (cents / 100).toFixed(2)
      })
      set({ exactInputs: nextExact })
    } else if (splitType === "PERCENTAGE") {
      set({ percentInputs: buildEvenPercentages(selectedParticipantIds) })
    }
  },

  reset: () => set({ ...INITIAL_STATE, expenseDate: getTodayIso() }),
}))
