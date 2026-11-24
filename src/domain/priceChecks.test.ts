import { counterTokens, fixedClock, FIXED_NOW } from '../shared/test/factories'
import {
  checkState,
  confidenceLabel,
  createAutoObservation,
  createCheckRecord,
  latestCheck,
} from './priceChecks'
import {
  parseSnagData,
  priceObservationSchema,
  type PriceCheck,
} from './schema'
import { createSeedData, SEED_PRODUCT_IDS } from './seed'

const deps = { clock: fixedClock, token: counterTokens() }
const URL_OK = 'https://shop.example.com/p'

const base = {
  productId: 'product_1',
  priceCents: 5950,
  observedOn: '2026-11-23',
  checkedUrl: URL_OK,
  variant: 'not-confirmed' as const,
  pageAvailability: 'in-stock' as const,
}

describe('createAutoObservation', () => {
  it('records an automatic, variant-not-confirmed price with the page it came from', () => {
    const result = createAutoObservation(base, deps)
    if (!result.ok) throw new Error(result.error)
    expect(result.value).toMatchObject({
      productId: 'product_1',
      observedCents: 5950,
      observedOn: '2026-11-23',
      recordedAt: FIXED_NOW,
      source: 'auto',
      confidence: 'auto-variant-not-confirmed',
      checkedUrl: URL_OK,
      pageAvailability: 'in-stock',
    })
    expect(result.value.id).toMatch(/^observation_/)
  })

  it('labels a matched variant as matched, never as verified or live', () => {
    const result = createAutoObservation({ ...base, variant: 'matched' }, deps)
    if (!result.ok) throw new Error(result.error)
    expect(result.value.confidence).toBe('auto-variant-matched')
    expect(JSON.stringify(result.value)).not.toMatch(/live|verified/i)
  })

  it.each([0, -5, 12.5, Number.NaN])('rejects the price %s', (priceCents) => {
    expect(createAutoObservation({ ...base, priceCents }, deps).ok).toBe(false)
  })

  it('rejects a bad date or address', () => {
    expect(
      createAutoObservation({ ...base, observedOn: 'today' }, deps).ok,
    ).toBe(false)
    expect(
      createAutoObservation(
        { ...base, checkedUrl: 'javascript:alert(1)' },
        deps,
      ).ok,
    ).toBe(false)
  })
})

describe('schema rules for provenance', () => {
  const manual = {
    id: 'observation_1',
    productId: 'product_1',
    observedCents: 100,
    observedOn: '2026-11-23',
    recordedAt: FIXED_NOW,
  }

  it('a manual price must be owner-entered and carry no page', () => {
    const ok = priceObservationSchema.safeParse({
      ...manual,
      source: 'manual',
      confidence: 'owner-entered',
    })
    expect(ok.success).toBe(true)
    for (const extra of [
      { confidence: 'auto-variant-matched' },
      { checkedUrl: URL_OK },
      { pageAvailability: 'in-stock' },
    ]) {
      expect(
        priceObservationSchema.safeParse({
          ...manual,
          source: 'manual',
          confidence: 'owner-entered',
          ...extra,
        }).success,
      ).toBe(false)
    }
  })

  it('an automatic price must name its page and cannot call itself owner-entered', () => {
    const auto = {
      ...manual,
      source: 'auto',
      confidence: 'auto-variant-matched',
    }
    expect(
      priceObservationSchema.safeParse({ ...auto, checkedUrl: URL_OK }).success,
    ).toBe(true)
    expect(priceObservationSchema.safeParse(auto).success).toBe(false)
    expect(
      priceObservationSchema.safeParse({
        ...auto,
        confidence: 'owner-entered',
        checkedUrl: URL_OK,
      }).success,
    ).toBe(false)
  })

  it('has no way to say "live" or "verified"', () => {
    for (const confidence of ['live', 'verified', 'auto-verified']) {
      expect(
        priceObservationSchema.safeParse({
          ...manual,
          source: 'auto',
          confidence,
          checkedUrl: URL_OK,
        }).success,
      ).toBe(false)
    }
  })
})

describe('createCheckRecord and the data integrity rules', () => {
  const seed = createSeedData(fixedClock)
  const productId = SEED_PRODUCT_IDS.ugg

  it('records a success pointing at its observation, and a failure with its reason', () => {
    const good = createCheckRecord(
      { productId, url: URL_OK, observationId: 'observation_a' },
      deps,
    )
    const bad = createCheckRecord(
      {
        productId,
        url: URL_OK,
        failureKind: 'blocked',
        reason: 'The store blocked the request.',
      },
      deps,
    )
    expect(good).toMatchObject({
      ok: true,
      value: { outcome: 'ok', observationId: 'observation_a' },
    })
    expect(bad).toMatchObject({
      ok: true,
      value: { outcome: 'failed', failureKind: 'blocked' },
    })
    if (good.ok) expect(good.value.failureKind).toBeUndefined()
  })

  it('refuses a failure with no reason', () => {
    expect(
      createCheckRecord(
        { productId, url: URL_OK, failureKind: 'blocked', reason: '  ' },
        deps,
      ).ok,
    ).toBe(false)
  })

  it('the dataset rejects a check for a missing product or a missing observation', () => {
    const orphan = createCheckRecord(
      {
        productId: 'product_nope',
        url: URL_OK,
        failureKind: 'blocked',
        reason: 'x',
      },
      deps,
    )
    const dangling = createCheckRecord(
      { productId, url: URL_OK, observationId: 'observation_missing' },
      deps,
    )
    if (!orphan.ok || !dangling.ok) throw new Error('setup')
    expect(parseSnagData({ ...seed, priceChecks: [orphan.value] }).ok).toBe(
      false,
    )
    expect(parseSnagData({ ...seed, priceChecks: [dangling.value] }).ok).toBe(
      false,
    )
  })
})

describe('checkState and latestCheck', () => {
  const check = (over: Partial<PriceCheck>): PriceCheck => ({
    id: 'check_x',
    productId: 'product_1',
    checkedAt: '2026-11-23T10:00:00.000Z',
    url: URL_OK,
    outcome: 'ok',
    observationId: 'observation_1',
    ...over,
  })
  const failed = (at: string): PriceCheck =>
    check({
      id: `check_${at}`,
      checkedAt: at,
      outcome: 'failed',
      observationId: undefined,
      failureKind: 'timeout',
      reason: 'The site took too long to answer.',
    })

  it('has nothing for a product never checked', () => {
    expect(checkState('product_1', [])).toEqual({
      lastCheckedAt: null,
      failure: null,
    })
  })

  it('reports the newest check regardless of array order', () => {
    const older = check({
      id: 'check_a',
      checkedAt: '2026-11-22T10:00:00.000Z',
    })
    const newer = failed('2026-11-23T12:00:00.000Z')
    expect(latestCheck('product_1', [newer, older])?.id).toBe(newer.id)
    expect(checkState('product_1', [newer, older])).toEqual({
      lastCheckedAt: '2026-11-23T12:00:00.000Z',
      failure: {
        kind: 'timeout',
        reason: 'The site took too long to answer.',
        at: '2026-11-23T12:00:00.000Z',
      },
    })
  })

  it('a later success clears the failure; other products do not matter', () => {
    const state = checkState('product_1', [
      failed('2026-11-23T09:00:00.000Z'),
      check({ checkedAt: '2026-11-23T10:00:00.000Z' }),
      { ...failed('2026-11-23T11:00:00.000Z'), productId: 'product_2' },
    ])
    expect(state.failure).toBeNull()
    expect(state.lastCheckedAt).toBe('2026-11-23T10:00:00.000Z')
  })
})

describe('confidenceLabel', () => {
  it('words each case without ever claiming live or verified', () => {
    expect(
      confidenceLabel({ source: 'manual', confidence: 'owner-entered' }),
    ).toBe('Entered by you')
    expect(
      confidenceLabel({
        source: 'auto',
        confidence: 'auto-variant-not-confirmed',
      }),
    ).toBe('Auto-checked, variant not confirmed')
    expect(
      confidenceLabel({ source: 'auto', confidence: 'auto-variant-matched' }),
    ).toBe('Auto-checked, matched your linked variant')
  })
})
