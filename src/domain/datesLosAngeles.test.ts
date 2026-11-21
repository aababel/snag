import { addDays, daysBetween, monthGrid, toIsoDate } from './dates'

// The zone is pinned to America/Los_Angeles in vite.config.ts (test.env.TZ).
// 2026: DST began Sunday March 8 (02:00 PST to 03:00 PDT) and ends Sunday
// November 1 (02:00 PDT to 01:00 PST).

describe('the test zone is really Los Angeles', () => {
  it('has the expected UTC offsets either side of the changes', () => {
    expect(new Date(2026, 2, 7, 12).getTimezoneOffset()).toBe(480) // PST
    expect(new Date(2026, 2, 9, 12).getTimezoneOffset()).toBe(420) // PDT
    expect(new Date(2026, 10, 2, 12).getTimezoneOffset()).toBe(480) // PST
  })
})

describe('local dates around daylight-saving changes', () => {
  it('toIsoDate gives the local day, not the UTC day, late in the evening', () => {
    // 23:30 PST on Nov 20 is already Nov 21 in UTC.
    expect(toIsoDate(new Date('2026-11-21T07:30:00.000Z'))).toBe('2026-11-20')
    // 00:30 PDT on Mar 9 is Mar 9 in UTC too, but 23:30 PST Mar 7 is Mar 8 UTC.
    expect(toIsoDate(new Date('2026-03-08T07:30:00.000Z'))).toBe('2026-03-07')
  })

  it('has no skipped or repeated day when adding days across the spring change', () => {
    expect(addDays('2026-03-07', 1)).toBe('2026-03-08')
    expect(addDays('2026-03-08', 1)).toBe('2026-03-09')
    expect(addDays('2026-03-07', 2)).toBe('2026-03-09')
  })

  it('has no skipped or repeated day when adding days across the autumn change', () => {
    expect(addDays('2026-10-31', 1)).toBe('2026-11-01')
    expect(addDays('2026-11-01', 1)).toBe('2026-11-02')
    expect(addDays('2026-10-31', 2)).toBe('2026-11-02')
    expect(addDays('2026-11-02', -2)).toBe('2026-10-31')
  })

  it('counts whole days across both changes', () => {
    expect(daysBetween('2026-03-07', '2026-03-09')).toBe(2)
    expect(daysBetween('2026-10-31', '2026-11-02')).toBe(2)
    expect(daysBetween('2026-10-28', '2026-11-04')).toBe(7)
    expect(daysBetween('2026-11-04', '2026-10-28')).toBe(-7)
  })

  it('builds a November 2026 grid that starts on Sunday Nov 1 with no shifted days', () => {
    const grid = monthGrid(2026, 11)
    expect(grid[0]?.[0]).toEqual({ date: '2026-11-01', inMonth: true })
    expect(grid.flat().map((c) => c.date)).toEqual(
      Array.from({ length: grid.length * 7 }, (_, i) =>
        addDays('2026-11-01', i),
      ),
    )
    expect(grid.at(-1)?.at(-1)?.date).toBe('2026-12-05')
  })

  it('builds a March 2026 grid whose rows run Sunday to Saturday through the spring change', () => {
    const grid = monthGrid(2026, 3)
    expect(grid[0]?.[0]?.date).toBe('2026-03-01')
    expect(grid[1]?.[0]).toEqual({ date: '2026-03-08', inMonth: true })
    expect(grid[1]?.[1]).toEqual({ date: '2026-03-09', inMonth: true })
  })
})
