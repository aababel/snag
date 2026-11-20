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
