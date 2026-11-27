export interface CurrencyInfo {
  code: string
  symbol: string
  name: string
  prefixSpace?: boolean
}

export const SUPPORTED_CURRENCY_LIST = [
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "CAD", symbol: "CA$", name: "Canadian Dollar" },
  { code: "AUD", symbol: "A$", name: "Australian Dollar" },
  { code: "SGD", symbol: "S$", name: "Singapore Dollar" },
  { code: "JPY", symbol: "¥", name: "Japanese Yen" },
  { code: "CHF", symbol: "CHF ", name: "Swiss Franc" },
  { code: "AED", symbol: "AED ", name: "UAE Dirham" },
  { code: "NZD", symbol: "NZ$", name: "New Zealand Dollar" },
  { code: "SEK", symbol: "SEK ", name: "Swedish Krona" },
] as const

export const SUPPORTED_CURRENCIES = [
  "INR",
  "USD",
  "EUR",
  "GBP",
  "CAD",
  "AUD",
  "SGD",
  "JPY",
  "CHF",
  "AED",
  "NZD",
  "SEK",
] as const

export type SupportedCurrency = (typeof SUPPORTED_CURRENCIES)[number]
export const DEFAULT_CURRENCY: SupportedCurrency = "INR"

const CURRENCY_SYMBOL_MAP: Record<string, string> = Object.fromEntries(
  SUPPORTED_CURRENCY_LIST.map(c => [c.code, c.symbol]),
)

export function isSupportedCurrency(value: string): value is SupportedCurrency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
}

export function normalizeSupportedCurrency(currency?: string | null): SupportedCurrency {
  if (!currency) return DEFAULT_CURRENCY
  const normalized = currency.trim().toUpperCase()
  return isSupportedCurrency(normalized) ? normalized : DEFAULT_CURRENCY
}

export function getCurrencySymbol(currency: string = DEFAULT_CURRENCY): string {
  const normalized = currency.trim().toUpperCase()
  return CURRENCY_SYMBOL_MAP[normalized] || CURRENCY_SYMBOL_MAP[DEFAULT_CURRENCY]
}

export interface CurrencyAmount {
  currency: SupportedCurrency
  amountCents: number
}

/**
 * Normalizes a metadata record / profile preferred currency safely.
 */
export function extractPreferredCurrency(metadata: unknown): SupportedCurrency {
  if (metadata && typeof metadata === "object" && "preferred_currency" in metadata) {
    const raw = (metadata as Record<string, unknown>).preferred_currency
    if (typeof raw === "string") {
      return normalizeSupportedCurrency(raw)
    }
  }
  return DEFAULT_CURRENCY
}

/**
 * Formats an absolute integer-cent value cleanly using currency-appropriate digit grouping
 * (e.g. Indian numbering 1,00,000.00 for INR, standard 100,000.00 for other currencies).
 */
export function formatGroupedAmountFromCents(absCents: number, currency: string = DEFAULT_CURRENCY): string {
  const normalized = currency.trim().toUpperCase()
  const locale = normalized === "INR" ? "en-IN" : "en-US"
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(Math.abs(absCents) / 100)
}

/**
 * Formats integer cents with currency symbol, avoiding circular dependency with split-calculator.
 */
export function formatCurrencyCents(cents: number, currency: string = DEFAULT_CURRENCY): string {
  const absAmount = formatGroupedAmountFromCents(cents, currency)
  const symbol = getCurrencySymbol(currency)
  return cents < 0 ? `-${symbol}${absAmount}` : `${symbol}${absAmount}`
}

/**
 * Filters out zero entries and sorts remaining currency amounts deterministically:
 * preferred currency first, then largest magnitude, then currency code.
 */
export function sortNonZeroCurrencyAmounts(
  amounts: Iterable<CurrencyAmount>,
  preferredCurrency: SupportedCurrency = DEFAULT_CURRENCY,
): CurrencyAmount[] {
  return Array.from(amounts)
    .filter(entry => entry.amountCents !== 0)
    .sort((a, b) => {
      if (a.currency === preferredCurrency && b.currency !== preferredCurrency) return -1
      if (b.currency === preferredCurrency && a.currency !== preferredCurrency) return 1
      const diff = Math.abs(b.amountCents) - Math.abs(a.amountCents)
      if (diff !== 0) return diff
      return a.currency.localeCompare(b.currency)
    })
}

/**
 * Formats an array of currency-segregated net balances into a readable string.
 */
export function formatCurrencyAmounts(
  amounts: CurrencyAmount[],
  options?: {
    signed?: boolean
    absolute?: boolean
    fallbackCurrency?: SupportedCurrency
    separator?: string
  },
): string {
  const signed = options?.signed ?? false
  const absolute = options?.absolute ?? false
  const fallbackCurrency = options?.fallbackCurrency ?? DEFAULT_CURRENCY
  const separator = options?.separator ?? " · "

  const nonZero = amounts.filter(item => item.amountCents !== 0)
  if (nonZero.length === 0) {
    return formatCurrencyCents(0, fallbackCurrency)
  }

  return nonZero
    .map(item => {
      const val = absolute ? Math.abs(item.amountCents) : item.amountCents
      const formatted = formatCurrencyCents(Math.abs(val), item.currency)
      if (!signed || absolute) {
        return val < 0 ? `-${formatted}` : formatted
      }
      return val > 0 ? `+${formatted}` : `-${formatted}`
    })
    .join(separator)
}

/**
 * Evaluates overall visual sign polarity across one or more currency balances.
 * Returns 1 if all non-zero balances are positive, -1 if all are negative, 0 if settled or mixed.
 */
export function getAggregateBalancePolarity(amounts: CurrencyAmount[]): -1 | 0 | 1 {
  const nonZero = amounts.filter(item => item.amountCents !== 0)
  if (nonZero.length === 0) return 0
  const hasPositive = nonZero.some(item => item.amountCents > 0)
  const hasNegative = nonZero.some(item => item.amountCents < 0)
  if (hasPositive && hasNegative) return 0
  return hasPositive ? 1 : -1
}
