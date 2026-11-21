import {
  counterTokens,
  fixedClock,
  makeObservation,
  makeProduct,
} from '../shared/test/factories'
import {
  appendObservation,
  considerCeilingCents,
  createObservation,
  historyFor,
  latestObservation,
  lowestObservation,
  savingsCents,
  signedSavingsCents,
  suggestTarget,
} from './pricing'

describe('createObservation', () => {
  const deps = { clock: fixedClock, token: counterTokens() }

  it('creates a dated observation with a stable id and recorded time', () => {
    const result = createObservation(
      {
        productId: 'product_1',
        observedCents: 13900,
        observedOn: '2026-11-18',
      },
      deps,
    )
    expect(result.ok).toBe(true)
    if (result.ok) {
      expect(result.value.id).toMatch(/^observation_t\d+$/)
      expect(result.value.recordedAt).toBe('2026-11-19T12:00:00.000Z')
      expect(result.value.observedOn).toBe('2026-11-18')
    }
  })

  it('rejects fractional or negative cents', () => {
    for (const observedCents of [10.5, -1]) {
      const result = createObservation(
        { productId: 'product_1', observedCents, observedOn: '2026-11-18' },
        deps,
      )
      expect(result.ok).toBe(false)
    }
  })

  it('rejects a $0 price', () => {
    const result = createObservation(
      { productId: 'product_1', observedCents: 0, observedOn: '2026-11-18' },
      deps,
    )
    expect(result).toEqual({
      ok: false,
      error: expect.stringMatching(/more than \$0/),
    })
  })

  it('rejects an invalid observation date', () => {
    const result = createObservation(
      { productId: 'product_1', observedCents: 100, observedOn: '11/18/2026' },
      deps,
    )
    expect(result.ok).toBe(false)
  })
})

describe('append-only history', () => {
  it('appends without mutating or replacing earlier observations', () => {
    const first = makeObservation({ observedCents: 15000 })
    const second = makeObservation({
      observedCents: 14000,
      observedOn: first.observedOn, // same day: both must be kept
    })
    const history = [first]
    const result = appendObservation(history, second)
    expect(result.ok).toBe(true)
    if (result.ok) expect(result.value).toEqual([first, second])
    expect(history).toEqual([first])
  })

  it('refuses a duplicate id instead of overwriting', () => {
    const obs = makeObservation()
    expect(appendObservation([obs], obs).ok).toBe(false)
  })
})

describe('history queries', () => {
  const older = makeObservation({
    observedCents: 15000,
    observedOn: '2026-11-10',
  })
  const newer = makeObservation({
    observedCents: 14000,
    observedOn: '2026-11-18',
  })
  const cheapest = makeObservation({
    observedCents: 12000,
    observedOn: '2026-11-12',
  })
  const other = makeObservation({ productId: 'product_2', observedCents: 1 })
  const all = [newer, other, older, cheapest]

  it('orders one product history oldest first and ignores other products', () => {
    expect(historyFor('product_1', all)).toEqual([older, cheapest, newer])
  })

  it('uses the latest observation date, not insertion order', () => {
    expect(latestObservation('product_1', all)).toEqual(newer)
  })

  it('breaks same-day ties by recorded time, then insertion order', () => {
    const early = makeObservation({
      observedOn: '2026-11-18',
      recordedAt: '2026-11-18T08:00:00.000Z',
      observedCents: 100,
    })
    const late = makeObservation({
      observedOn: '2026-11-18',
      recordedAt: '2026-11-18T09:00:00.000Z',
      observedCents: 200,
    })
    expect(latestObservation('product_1', [late, early])).toEqual(late)
    const twinA = makeObservation({ observedCents: 1 })
    const twinB = makeObservation({ observedCents: 2 })
    expect(latestObservation('product_1', [twinA, twinB])).toEqual(twinB)
  })

  it('finds the lowest price seen', () => {
    expect(lowestObservation('product_1', all)).toEqual(cheapest)
  })

  it('returns null when nothing was observed', () => {
    expect(latestObservation('product_9', all)).toBeNull()
    expect(lowestObservation('product_9', all)).toBeNull()
  })
})

describe('considerCeilingCents', () => {
  it('defaults to target plus the margin, rounded to cents', () => {
    expect(
      considerCeilingCents({ targetCents: 14500, considerCents: null }, 15),
    ).toBe(16675)
    expect(
      considerCeilingCents({ targetCents: 2999, considerCents: null }, 15),
    ).toBe(3449)
  })

  it('prefers the per-product override', () => {
    expect(
      considerCeilingCents({ targetCents: 14500, considerCents: 15500 }, 15),
    ).toBe(15500)
  })

  it('never lets an override sit below the target', () => {
    expect(
      considerCeilingCents(
        makeProduct({ targetCents: 8000, considerCents: 7000 }),
        15,
      ),
    ).toBe(8000)
  })

  it('is null without a target', () => {
    expect(
      considerCeilingCents({ targetCents: null, considerCents: 5000 }, 15),
    ).toBeNull()
  })
})

describe('savingsCents', () => {
  it('is reference minus price, floored at zero', () => {
    expect(savingsCents(17495, 14500)).toBe(2995)
    expect(savingsCents(10000, 12000)).toBe(0)
  })

  it('is null when either price is unknown', () => {
    expect(savingsCents(null, 100)).toBeNull()
    expect(savingsCents(100, null)).toBeNull()
  })
})

describe('suggestTarget', () => {
  const product = makeProduct({ id: 'p1', referenceCents: 10000 })
  const obs = (cents: number, observedOn: string) =>
    makeObservation({ productId: 'p1', observedCents: cents, observedOn })

  it('is the reference price minus the percentage', () => {
    const s = suggestTarget(product, [], 20)
    expect(s.cents).toBe(8000)
    expect(s.reason).toBe('Reference price $100.00 minus 20%.')
    expect(s.lowestSeen).toBeNull()
  })

  it('rounds the discount half up to a whole cent', () => {
    // 17495 * 15% = 2624.25 -> 2624
    expect(
      suggestTarget({ id: 'p1', referenceCents: 17495 }, [], 15).cents,
    ).toBe(14871)
    // 1005 * 10% = 100.5 -> 101 (half up)
    expect(
      suggestTarget({ id: 'p1', referenceCents: 1005 }, [], 10).cents,
    ).toBe(904)
  })

  it('never suggests $0', () => {
    expect(suggestTarget({ id: 'p1', referenceCents: 1 }, [], 90).cents).toBe(1)
  })

  it('gives no suggestion, and says why, without a reference price', () => {
    const s = suggestTarget({ id: 'p1', referenceCents: null }, [], 20)
    expect(s.cents).toBeNull()
    expect(s.reason).toMatch(/reference price/i)
  })

  it('stays quiet about the lowest seen price below 3 observations', () => {
    const s = suggestTarget(
      product,
      [obs(9000, '2026-11-01'), obs(7000, '2026-11-02')],
      20,
    )
    expect(s.lowestSeen).toBeNull()
    expect(s.reason).not.toMatch(/lowest/)
  })

  it('adds the lowest seen price, as information only, from 3 observations', () => {
    const s = suggestTarget(
      product,
      [
        obs(9000, '2026-11-01'),
        obs(7000, '2026-11-05'),
        obs(8000, '2026-11-09'),
        makeObservation({ productId: 'other', observedCents: 100 }),
      ],
      20,
    )
    expect(s.cents).toBe(8000) // unchanged by the hint
    expect(s.lowestSeen).toEqual({ cents: 7000, observedOn: '2026-11-05' })
    expect(s.reason).toContain('lowest price you have seen is $70.00 on')
  })

  it.each([0, 91, 20.5, Number.NaN, -5])('rejects a discount of %s', (bad) => {
    expect(() => suggestTarget(product, [], bad)).toThrow(RangeError)
  })

  it.each([1, 90])('accepts the bound %s', (ok) => {
    expect(() => suggestTarget(product, [], ok)).not.toThrow()
  })
})

describe('signedSavingsCents', () => {
  it('is reference minus price paid when you paid less', () => {
    expect(signedSavingsCents(8800, 6800)).toBe(2000)
  })

  it('is zero when you paid exactly the reference price (no discount)', () => {
    expect(signedSavingsCents(10000, 10000)).toBe(0)
  })

  it('is negative when you paid more than the reference price', () => {
    expect(signedSavingsCents(8800, 9200)).toBe(-400)
  })

  it('is null when there is no reference price', () => {
    expect(signedSavingsCents(null, 6800)).toBeNull()
  })

  it('is null for a $0 reference, which is not a usable yardstick', () => {
    expect(signedSavingsCents(0, 6800)).toBeNull()
    expect(signedSavingsCents(0, 0)).toBeNull()
  })

  it('handles a free item against a real reference', () => {
    expect(signedSavingsCents(5000, 0)).toBe(5000)
  })

  it('stays exact in whole cents', () => {
    expect(signedSavingsCents(1999, 1000)).toBe(999)
    expect(Number.isInteger(signedSavingsCents(9999999999, 1) as number)).toBe(
      true,
    )
  })
})
