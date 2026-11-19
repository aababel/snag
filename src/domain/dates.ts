/** Calendar dates are plain `YYYY-MM-DD` strings in the user's local time. */
export function toIsoDate(date: Date): string {
  const y = String(date.getFullYear()).padStart(4, '0')
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

/** Adds whole days to a `YYYY-MM-DD` date (month and year rollover included). */
export function addDays(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (y === undefined || m === undefined || d === undefined) {
    throw new RangeError(`Not an ISO date: ${isoDate}`)
  }
  return toIsoDate(new Date(y, m - 1, d + days))
}

const MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'May',
  'Jun',
  'Jul',
  'Aug',
  'Sep',
  'Oct',
  'Nov',
  'Dec',
] as const

/** "Nov 18, 2026" (or "Nov 18" when `withYear` is false). No locale lookups. */
export function formatDate(isoDate: string, withYear = true): string {
  const [y, m, d] = isoDate.split('-').map(Number)
  const month = m === undefined ? undefined : MONTHS[m - 1]
  if (y === undefined || month === undefined || d === undefined) {
    throw new RangeError(`Not an ISO date: ${isoDate}`)
  }
  return withYear ? `${month} ${d}, ${y}` : `${month} ${d}`
}
