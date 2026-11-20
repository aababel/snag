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

const DAY_MS = 86_400_000

function dayNumber(isoDate: string): number {
  const [y, m, d] = isoDate.split('-').map(Number)
  if (y === undefined || m === undefined || d === undefined) {
    throw new RangeError(`Not an ISO date: ${isoDate}`)
  }
  return Math.round(Date.UTC(y, m - 1, d) / DAY_MS)
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: string, to: string): number {
  return dayNumber(to) - dayNumber(from)
}

export interface CalendarCell {
  date: string
  inMonth: boolean
}

/**
 * Weeks (Sunday first) covering a month, padded with days from the
 * neighbouring months so every row has seven cells. `month` is 1 to 12.
 */
export function monthGrid(year: number, month: number): CalendarCell[][] {
  if (!Number.isInteger(month) || month < 1 || month > 12) {
    throw new RangeError('month must be 1 to 12')
  }
  const firstOfMonth = toIsoDate(new Date(year, month - 1, 1))
  const startOffset = new Date(year, month - 1, 1).getDay()
  const daysInMonth = new Date(year, month, 0).getDate()
  const weekCount = Math.ceil((startOffset + daysInMonth) / 7)
  const weeks: CalendarCell[][] = []
  for (let w = 0; w < weekCount; w++) {
    const week: CalendarCell[] = []
    for (let d = 0; d < 7; d++) {
      const date = addDays(firstOfMonth, w * 7 + d - startOffset)
      week.push({
        date,
        inMonth: date.slice(0, 7) === firstOfMonth.slice(0, 7),
      })
    }
    weeks.push(week)
  }
  return weeks
}

export function monthTitle(year: number, month: number): string {
  const names = [
    'January',
    'February',
    'March',
    'April',
    'May',
    'June',
    'July',
    'August',
    'September',
    'October',
    'November',
    'December',
  ]
  return `${names[month - 1] ?? ''} ${year}`
}
