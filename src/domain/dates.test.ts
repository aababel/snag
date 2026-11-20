import {
  addDays,
  daysBetween,
  formatDate,
  monthGrid,
  monthTitle,
  toIsoDate,
} from './dates'

describe('dates', () => {
  it('formats local dates with zero padding', () => {
    expect(toIsoDate(new Date(2026, 0, 5))).toBe('2026-01-05')
  })

  it('adds days across month and year boundaries', () => {
    expect(addDays('2026-11-28', 5)).toBe('2026-12-03')
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01')
    expect(addDays('2026-03-01', -1)).toBe('2026-02-28')
  })

  it('rejects malformed dates', () => {
    expect(() => addDays('nope', 1)).toThrow(RangeError)
  })

  it('formats dates for display', () => {
    expect(formatDate('2026-11-18')).toBe('Nov 18, 2026')
    expect(formatDate('2026-01-05', false)).toBe('Jan 5')
    expect(() => formatDate('2026-13-01')).toThrow(RangeError)
  })

  it('counts days between dates, including across DST changes', () => {
    expect(daysBetween('2026-11-19', '2026-11-27')).toBe(8)
    expect(daysBetween('2026-11-27', '2026-11-19')).toBe(-8)
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
    expect(daysBetween('2026-11-19', '2026-11-19')).toBe(0)
  })

  it('builds a Sunday-first month grid padded to full weeks', () => {
    const grid = monthGrid(2026, 11) // Nov 1, 2026 is a Sunday
    expect(grid[0]?.[0]).toEqual({ date: '2026-11-01', inMonth: true })
    expect(grid).toHaveLength(5)
    expect(grid.every((week) => week.length === 7)).toBe(true)
    expect(grid.at(-1)?.[6]).toEqual({ date: '2026-12-05', inMonth: false })

    const feb = monthGrid(2026, 2) // starts Sunday, 28 days: exactly four weeks
    expect(feb).toHaveLength(4)
    const dec = monthGrid(2026, 12) // starts Tuesday
    expect(dec[0]?.[0]).toEqual({ date: '2026-11-29', inMonth: false })
    expect(dec[0]?.[2]).toEqual({ date: '2026-12-01', inMonth: true })
  })

  it('rejects an invalid month and titles months', () => {
    expect(() => monthGrid(2026, 13)).toThrow(RangeError)
    expect(monthTitle(2026, 11)).toBe('November 2026')
  })
})
