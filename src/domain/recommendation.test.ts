import { makeObservation, makeProduct } from '../shared/test/factories'
import { recommend } from './recommendation'

const settings = { considerMarginPercent: 15 }
const TODAY = '2026-11-19'
// target 14500 -> consider ceiling 16675
const ugg = makeProduct({ id: 'product_1', targetCents: 14500 })
const seen = (observedCents: number, observedOn = '2026-11-18') =>
  makeObservation({ productId: 'product_1', observedCents, observedOn })

describe('recommend', () => {
  it('is BUY_NOW at exactly the target', () => {
    const r = recommend(ugg, [seen(14500)], settings, TODAY)
    expect(r?.status).toBe('BUY_NOW')
    expect(r?.reason).toContain('$145.00')
  })

  it('is BUY_NOW below the target', () => {
    expect(recommend(ugg, [seen(12000)], settings, TODAY)?.status).toBe(
      'BUY_NOW',
    )
  })

  it('is CONSIDER one cent above the target', () => {
    const r = recommend(ugg, [seen(14501)], settings, TODAY)
    expect(r?.status).toBe('CONSIDER')
    expect(r?.reason).toContain('$0.01 above')
  })

  it('is CONSIDER at exactly the ceiling', () => {
    expect(recommend(ugg, [seen(16675)], settings, TODAY)?.status).toBe(
      'CONSIDER',
    )
  })

  it('is WAIT one cent above the ceiling', () => {
    const r = recommend(ugg, [seen(16676)], settings, TODAY)
    expect(r?.status).toBe('WAIT')
    expect(r?.reason).toContain('$166.75')
  })

  it('honours a per-product consider price', () => {
    const generous = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      considerCents: 20000,
    })
    expect(recommend(generous, [seen(19999)], settings, TODAY)?.status).toBe(
      'CONSIDER',
    )
    expect(recommend(generous, [seen(20001)], settings, TODAY)?.status).toBe(
      'WAIT',
    )
  })

  it('honours a different global margin', () => {
    expect(
      recommend(ugg, [seen(15950)], { considerMarginPercent: 10 }, TODAY)
        ?.status,
    ).toBe('CONSIDER')
    expect(
      recommend(ugg, [seen(15951)], { considerMarginPercent: 10 }, TODAY)
        ?.status,
    ).toBe('WAIT')
  })

  it('is UNKNOWN without any observed price, and says how to fix it', () => {
    const r = recommend(ugg, [], settings, TODAY)
    expect(r?.status).toBe('UNKNOWN')
    expect(r?.reason).toMatch(/no price recorded/i)
    expect(r?.observedCents).toBeNull()
  })

  it('is UNKNOWN when there is a price but no target', () => {
    const noTarget = makeProduct({ id: 'product_1', targetCents: null })
    const r = recommend(noTarget, [seen(9999)], settings, TODAY)
    expect(r?.status).toBe('UNKNOWN')
    expect(r?.reason).toContain('$99.99')
  })

  it('judges by the latest observation, not the cheapest', () => {
    const history = [seen(12000, '2026-11-01'), seen(18000, '2026-11-18')]
    expect(recommend(ugg, history, settings, TODAY)?.status).toBe('WAIT')
  })

  it('never returns BUY_NOW for an out-of-stock item', () => {
    const oos = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'out-of-stock',
    })
    const r = recommend(oos, [seen(10000)], settings, TODAY)
    expect(r?.status).toBe('WAIT')
    expect(r?.reason).toMatch(/out of stock/i)
  })

  it('keeps CONSIDER and WAIT for out-of-stock items above target', () => {
    const oos = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'out-of-stock',
    })
    expect(recommend(oos, [seen(15000)], settings, TODAY)?.status).toBe(
      'CONSIDER',
    )
  })

  it('allows BUY_NOW when stock is unknown but asks to confirm', () => {
    const unsure = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'unknown',
    })
    const r = recommend(unsure, [seen(14000)], settings, TODAY)
    expect(r?.status).toBe('BUY_NOW')
    expect(r?.reason).toMatch(/confirm it is in stock/i)
  })

  it('returns null for purchased and skipped products', () => {
    for (const status of ['purchased', 'skipped'] as const) {
      const done = makeProduct({ id: 'product_1', status })
      expect(recommend(done, [seen(1)], settings, TODAY)).toBeNull()
    }
  })

  it('includes the observation date in the reason', () => {
    expect(
      recommend(ugg, [seen(14500, '2026-11-17')], settings, TODAY)?.reason,
    ).toContain('Nov 17, 2026')
  })
})

describe('recommend: stale prices and stock', () => {
  const daysAgo = (n: number) => {
    const d = new Date(Date.UTC(2026, 10, 19 - n))
    return d.toISOString().slice(0, 10)
  }

  it('adds no note for a price exactly 7 days old', () => {
    const r = recommend(ugg, [seen(14500, daysAgo(7))], settings, TODAY)
    expect(r?.status).toBe('BUY_NOW')
    expect(r?.reason).not.toMatch(/days old/)
  })

  it('counts the 7 days the same across a daylight-saving change', () => {
    // Nov 1, 2026 is a 25-hour day in Los Angeles; whole dates are unaffected.
    const across = recommend(
      ugg,
      [seen(14500, '2026-10-28')],
      settings,
      '2026-11-04',
    )
    expect(across?.reason).not.toMatch(/days old/)
    const over = recommend(
      ugg,
      [seen(14500, '2026-10-27')],
      settings,
      '2026-11-04',
    )
    expect(over?.reason).toMatch(/price is 8 days old/)
  })

  it('adds no note for a price dated after today (clock skew or a late-evening entry)', () => {
    const r = recommend(
      ugg,
      [seen(14500, '2026-11-20')],
      settings,
      '2026-11-19',
    )
    expect(r?.reason).not.toMatch(/days old/)
  })

  it('keeps the category but says the price is stale after 7 days', () => {
    const r = recommend(ugg, [seen(14500, daysAgo(8))], settings, TODAY)
    expect(r?.status).toBe('BUY_NOW')
    expect(r?.reason).toMatch(/price is 8 days old/)
    expect(r?.reason).toMatch(/recheck/i)
  })

  it('applies to every category that has a price', () => {
    for (const cents of [14501, 16676]) {
      const r = recommend(ugg, [seen(cents, daysAgo(30))], settings, TODAY)
      expect(r?.reason).toMatch(/price is 30 days old/)
    }
    const noTarget = makeProduct({ id: 'product_1', targetCents: null })
    const r = recommend(noTarget, [seen(9000, daysAgo(30))], settings, TODAY)
    expect(r?.status).toBe('UNKNOWN')
    expect(r?.reason).toMatch(/price is 30 days old/)
  })

  it('judges staleness by the latest observation, not an older one', () => {
    const r = recommend(
      ugg,
      [seen(14500, daysAgo(40)), seen(14500, daysAgo(2))],
      settings,
      TODAY,
    )
    expect(r?.reason).not.toMatch(/days old/)
  })

  it('mentions stock when an out-of-stock item is CONSIDER', () => {
    const oos = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'out-of-stock',
    })
    const r = recommend(oos, [seen(15000)], settings, TODAY)
    expect(r?.status).toBe('CONSIDER')
    expect(r?.reason).toMatch(/out of stock/i)
  })
})

describe('recommend: thresholds and rounding at the verdict level', () => {
  // target $10.01 + 15% = $1.5015 -> rounds to $1.50 -> ceiling $11.51
  const cheap = makeProduct({ id: 'product_1', targetCents: 1001 })

  it('rounds the CONSIDER ceiling to a whole cent before comparing', () => {
    expect(recommend(cheap, [seen(1151)], settings, TODAY)?.status).toBe(
      'CONSIDER',
    )
    expect(recommend(cheap, [seen(1152)], settings, TODAY)?.status).toBe('WAIT')
    expect(recommend(cheap, [seen(1151)], settings, TODAY)?.considerCents).toBe(
      1151,
    )
  })

  it('rounds a half cent up (target 10 cents + 15% = 11.5 -> 12)', () => {
    const tiny = makeProduct({ id: 'product_1', targetCents: 10 })
    expect(recommend(tiny, [seen(12)], settings, TODAY)?.status).toBe(
      'CONSIDER',
    )
    expect(recommend(tiny, [seen(13)], settings, TODAY)?.status).toBe('WAIT')
  })

  it('with a 0% margin there is no CONSIDER band at all', () => {
    const none = { considerMarginPercent: 0 }
    expect(recommend(ugg, [seen(14500)], none, TODAY)?.status).toBe('BUY_NOW')
    expect(recommend(ugg, [seen(14501)], none, TODAY)?.status).toBe('WAIT')
  })

  it('follows the target even when it is above the reference price', () => {
    // A stale reference is not a reason to hide a buy signal the owner asked for.
    const odd = makeProduct({
      id: 'product_1',
      referenceCents: 10000,
      targetCents: 12000,
    })
    expect(recommend(odd, [seen(11500)], settings, TODAY)?.status).toBe(
      'BUY_NOW',
    )
  })

  it('is UNKNOWN, not WAIT, for an out-of-stock item with no price yet', () => {
    const gone = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'out-of-stock',
    })
    expect(recommend(gone, [], settings, TODAY)?.status).toBe('UNKNOWN')
  })

  it('is UNKNOWN for an out-of-stock item with a price but no target', () => {
    const gone = makeProduct({
      id: 'product_1',
      targetCents: null,
      availability: 'out-of-stock',
    })
    expect(recommend(gone, [seen(10000)], settings, TODAY)?.status).toBe(
      'UNKNOWN',
    )
  })

  it('ignores observations of other products', () => {
    const other = makeObservation({ productId: 'product_2', observedCents: 1 })
    expect(recommend(ugg, [other], settings, TODAY)?.status).toBe('UNKNOWN')
  })

  it('is WAIT for a price far above the ceiling, citing the ceiling in dollars', () => {
    const r = recommend(ugg, [seen(99999)], settings, TODAY)
    expect(r?.status).toBe('WAIT')
    expect(r?.reason).toContain('$166.75')
  })
})
