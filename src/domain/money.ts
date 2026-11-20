import { err, ok, type Result } from '../shared/storage/result'

/** Money is always a whole number of cents. Never store dollars as floats. */
export type Cents = number

/** Upper bound for a single entered amount ($99,999,999.99); guards overflow. */
export const MAX_CENTS = 9_999_999_999

export function isCents(value: unknown): value is Cents {
  return (
    typeof value === 'number' &&
    Number.isSafeInteger(value) &&
    value >= 0 &&
    value <= MAX_CENTS
  )
}

/** Adds cent amounts; throws if the result stops being a safe integer. */
export function sumCents(values: readonly Cents[]): Cents {
  let total = 0
  for (const value of values) {
    if (!Number.isSafeInteger(value)) {
      throw new RangeError(`Not an integer number of cents: ${value}`)
    }
    total += value
    if (!Number.isSafeInteger(total)) {
      throw new RangeError('Cent total is too large to represent exactly')
    }
  }
  return total
}

/** `percent` of `cents`, rounded half up to a whole cent. */
export function percentOfCents(cents: Cents, percent: number): Cents {
  if (!Number.isSafeInteger(cents) || cents < 0) {
    throw new RangeError('cents must be a non-negative integer')
  }
  if (!Number.isInteger(percent) || percent < 0) {
    throw new RangeError('percent must be a non-negative integer')
  }
  return Math.round((cents * percent) / 100)
}

const MONEY_INPUT = /^\$?\s*(\d{1,3}(?:,\d{3})+|\d+)(?:\.(\d{1,2}))?$/

/**
 * Parses text a person typed ("$1,234.50", "145", "145.5") into cents. Works on
 * the digits as strings so no floating-point error can creep in.
 */
export function parseMoney(input: string): Result<Cents, string> {
  const text = input.trim()
  if (text === '') return err('Enter an amount.')
  if (text.startsWith('-')) return err('Enter an amount of $0 or more.')
  const match = MONEY_INPUT.exec(text)
  if (!match) {
    return err('Enter an amount like 145 or 145.50, with at most two decimals.')
  }
  const dollars = Number((match[1] ?? '').replaceAll(',', ''))
  const cents = Number((match[2] ?? '').padEnd(2, '0'))
  const total = dollars * 100 + cents
  if (!isCents(total)) return err('That amount is too large.')
  return ok(total)
}

/** "$1,234.50". Negative values (such as an overspend) get a leading minus. */
export function formatMoney(cents: Cents): string {
  if (!Number.isSafeInteger(cents)) {
    throw new RangeError(`Not an integer number of cents: ${cents}`)
  }
  const sign = cents < 0 ? '-' : ''
  const abs = Math.abs(cents)
  const dollars = String(Math.floor(abs / 100)).replace(
    /\B(?=(\d{3})+(?!\d))/g,
    ',',
  )
  return `${sign}$${dollars}.${String(abs % 100).padStart(2, '0')}`
}

/** "145.00", for pre-filling a text input. */
export function formatMoneyInput(cents: Cents): string {
  return formatMoney(cents).replace(/^-?\$/, '').replaceAll(',', '')
}
