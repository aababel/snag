import {
  formatMoney,
  formatMoneyInput,
  isCents,
  MAX_CENTS,
  parseMoney,
  percentOfCents,
  sumCents,
} from './money'

describe('parseMoney', () => {
  it.each([
    ['145', 14500],
    ['$145', 14500],
    ['145.5', 14550],
    ['145.05', 14505],
    ['$1,234.56', 123456],
    ['  0 ', 0],
    ['0.99', 99],
  ])('parses %s as %i cents', (text, cents) => {
    expect(parseMoney(text)).toEqual({ ok: true, value: cents })
  })

  it.each(['', '   ', 'abc', '1.234', '-5', '1,23', '12.', '.5', '$$5', '1e3'])(
    'rejects %j with a helpful message',
    (text) => {
      const result = parseMoney(text)
      expect(result.ok).toBe(false)
      if (!result.ok) expect(result.error.length).toBeGreaterThan(5)
    },
  )

  it('rejects amounts that are too large', () => {
    expect(parseMoney('999,999,999').ok).toBe(false)
  })

  it('avoids floating-point drift', () => {
    // 0.1 + 0.2 style problems: 19.99 * 100 is 1998.9999999999998 as a float.
    expect(parseMoney('19.99')).toEqual({ ok: true, value: 1999 })
  })
})

describe('formatMoney', () => {
  it.each([
    [0, '$0.00'],
    [5, '$0.05'],
    [14500, '$145.00'],
    [17495, '$174.95'],
    [123456789, '$1,234,567.89'],
    [-2500, '-$25.00'],
  ])('formats %i as %s', (cents, text) => {
    expect(formatMoney(cents)).toBe(text)
  })

  it('refuses non-integer input', () => {
    expect(() => formatMoney(10.5)).toThrow(RangeError)
  })

  it('formats for input fields without symbols or separators', () => {
    expect(formatMoneyInput(123456)).toBe('1234.56')
  })
})

describe('sumCents', () => {
  it('adds amounts exactly', () => {
    expect(sumCents([10000, 17495, 8500])).toBe(35995)
    expect(sumCents([])).toBe(0)
  })

  it('throws on fractional cents or unsafe totals', () => {
    expect(() => sumCents([1.5])).toThrow(RangeError)
    expect(() => sumCents([Number.MAX_SAFE_INTEGER, 1])).toThrow(RangeError)
  })
})

describe('percentOfCents', () => {
  it('rounds half up to a whole cent', () => {
    expect(percentOfCents(14500, 15)).toBe(2175)
    expect(percentOfCents(5500, 15)).toBe(825)
    expect(percentOfCents(1, 50)).toBe(1) // 0.5 rounds up
    expect(percentOfCents(2999, 15)).toBe(450) // 449.85
  })

  it('rejects bad inputs', () => {
    expect(() => percentOfCents(-1, 10)).toThrow(RangeError)
    expect(() => percentOfCents(100, 1.5)).toThrow(RangeError)
  })
})

describe('isCents', () => {
  it('accepts only bounded non-negative integers', () => {
    expect(isCents(0)).toBe(true)
    expect(isCents(MAX_CENTS)).toBe(true)
    expect(isCents(MAX_CENTS + 1)).toBe(false)
    expect(isCents(-1)).toBe(false)
    expect(isCents(1.5)).toBe(false)
    expect(isCents('5')).toBe(false)
  })
})

describe('parseMoney: edge cases people actually type', () => {
  it.each([
    ['$1,234.5', 123450],
    ['$ 5', 500],
    ['1,000', 100000],
    ['0001', 100],
    ['99999999.99', 9999999999],
  ])('accepts %j as %i cents', (text, cents) => {
    expect(parseMoney(text)).toEqual({ ok: true, value: cents })
  })

  it.each([
    '.99',
    '12.345',
    '1e3',
    '1E3',
    '-0',
    '-$5',
    '+5',
    '5-',
    '(5)',
    '5 dollars',
    '1,23,456',
    '1,2345',
    ',500',
    '１２３', // full-width digits
    '१२३', // Devanagari digits
    'Infinity',
    'NaN',
    '0x10',
    '5\n6',
  ])('rejects %j without throwing', (text) => {
    expect(() => parseMoney(text)).not.toThrow()
    expect(parseMoney(text).ok).toBe(false)
  })

  it.each([
    '100000000',
    '99999999.995',
    '1'.repeat(400),
    '9'.repeat(400) + '.99',
  ])('rejects an amount that is too large: %.20s', (text) => {
    const result = parseMoney(text)
    expect(result.ok).toBe(false)
  })

  it('never produces a value that is not a safe, non-negative whole number of cents', () => {
    for (const text of ['0', '0.01', '99999999.99', '$1,234.50', '7.1']) {
      const result = parseMoney(text)
      if (!result.ok) throw new Error(text)
      expect(Number.isSafeInteger(result.value)).toBe(true)
      expect(result.value).toBeGreaterThanOrEqual(0)
    }
  })
})
