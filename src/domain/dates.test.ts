import { addDays, formatDate, toIsoDate } from './dates'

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
})
