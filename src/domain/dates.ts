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
