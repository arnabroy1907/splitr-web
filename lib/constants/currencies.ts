export interface CurrencyInfo {
  code: string
  symbol: string
  name: string
  prefixSpace?: boolean
}

export const SUPPORTED_CURRENCY_LIST = [
  { code: "USD", symbol: "$", name: "US Dollar" },
  { code: "EUR", symbol: "€", name: "Euro" },
  { code: "GBP", symbol: "£", name: "British Pound" },
  { code: "INR", symbol: "₹", name: "Indian Rupee" },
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
  "USD",
  "EUR",
  "GBP",
  "INR",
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

const CURRENCY_SYMBOL_MAP: Record<string, string> = Object.fromEntries(
  SUPPORTED_CURRENCY_LIST.map(c => [c.code, c.symbol]),
)

export function isSupportedCurrency(value: string): value is SupportedCurrency {
  return (SUPPORTED_CURRENCIES as readonly string[]).includes(value)
}

export function normalizeSupportedCurrency(currency?: string | null): SupportedCurrency {
  if (!currency) return "USD"
  const normalized = currency.trim().toUpperCase()
  return isSupportedCurrency(normalized) ? normalized : "USD"
}

export function getCurrencySymbol(currency = "USD"): string {
  const normalized = currency.trim().toUpperCase()
  return CURRENCY_SYMBOL_MAP[normalized] || "$"
}
