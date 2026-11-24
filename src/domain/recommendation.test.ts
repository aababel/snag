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

describe('recommend with automatic prices and failed checks', () => {
  const auto = (
    observedCents: number,
    over: Partial<ReturnType<typeof makeObservation>> = {},
  ) =>
    makeObservation({
      productId: 'product_1',
      observedCents,
      observedOn: '2026-11-18',
      source: 'auto',
      confidence: 'auto-variant-not-confirmed',
      checkedUrl: 'https://shop.example.com/p',
      pageAvailability: 'in-stock',
      ...over,
    })
  const failedCheck = (checkedAt = '2026-11-19T10:00:00.000Z') => ({
    id: 'check_1',
    productId: 'product_1',
    checkedAt,
    url: 'https://shop.example.com/p',
    outcome: 'failed' as const,
    failureKind: 'blocked' as const,
    reason: 'The store blocked the request.',
  })

  it('feeds an automatic price into the same thresholds in integer cents', () => {
    expect(recommend(ugg, [auto(14500)], settings, TODAY)?.status).toBe(
      'BUY_NOW',
    )
    expect(recommend(ugg, [auto(14501)], settings, TODAY)?.status).toBe(
      'CONSIDER',
    )
    expect(recommend(ugg, [auto(16676)], settings, TODAY)?.status).toBe('WAIT')
  })

  it('says when the verdict rests on a price whose variant was not confirmed', () => {
    const r = recommend(ugg, [auto(14000)], settings, TODAY)
    expect(r?.status).toBe('BUY_NOW')
    expect(r?.reason).toMatch(
      /could not confirm the price applies to your size or color/,
    )
    expect(r?.basis).toEqual({
      automatic: true,
      variantNotConfirmed: true,
      stale: false,
    })
  })

  it('does not warn about the variant when the page data matched it', () => {
    const r = recommend(
      ugg,
      [auto(14000, { confidence: 'auto-variant-matched' })],
      settings,
      TODAY,
    )
    expect(r?.reason).toMatch(/matched your linked variant/)
    expect(r?.reason).not.toMatch(/could not confirm/)
    expect(r?.basis?.variantNotConfirmed).toBe(false)
  })

  it('has no automatic wording for a manual price, and basis says so', () => {
    const r = recommend(ugg, [seen(14000)], settings, TODAY)
    expect(r?.reason).not.toMatch(/Snag read this/)
    expect(r?.basis).toEqual({
      automatic: false,
      variantNotConfirmed: false,
      stale: false,
    })
  })

  it('keeps the last good price when the newest check failed, and calls it stale', () => {
    const r = recommend(ugg, [auto(14000)], settings, TODAY, [failedCheck()])
    expect(r?.status).toBe('BUY_NOW') // not UNKNOWN
    expect(r?.observedCents).toBe(14000)
    expect(r?.reason).toMatch(/latest automatic check failed/)
    expect(r?.reason).toMatch(/store blocked the request/)
    expect(r?.reason).toMatch(/last good price/)
    expect(r?.basis?.stale).toBe(true)
  })

  it('also keeps a manual price when the newest check failed', () => {
    const r = recommend(ugg, [seen(16000)], settings, TODAY, [failedCheck()])
    expect(r?.status).toBe('CONSIDER')
    expect(r?.basis).toMatchObject({ automatic: false, stale: true })
  })

  it('is not stale once a later check succeeded', () => {
    const ok = {
      id: 'check_2',
      productId: 'product_1',
      checkedAt: '2026-11-19T11:00:00.000Z',
      url: 'https://shop.example.com/p',
      outcome: 'ok' as const,
      observationId: 'observation_x',
    }
    const r = recommend(ugg, [auto(14000)], settings, TODAY, [
      failedCheck(),
      ok,
    ])
    expect(r?.basis?.stale).toBe(false)
    expect(r?.reason).not.toMatch(/failed/)
  })

  it('ignores another product failed check', () => {
    const other = { ...failedCheck(), productId: 'product_2' }
    expect(
      recommend(ugg, [auto(14000)], settings, TODAY, [other])?.basis?.stale,
    ).toBe(false)
  })

  it('stays UNKNOWN with no price at all, even after a failed check', () => {
    const r = recommend(ugg, [], settings, TODAY, [failedCheck()])
    expect(r?.status).toBe('UNKNOWN')
    expect(r?.basis).toBeNull()
  })

  it('treats a page that says out of stock as WAIT only when the variant matched', () => {
    const matched = recommend(
      ugg,
      [
        auto(14000, {
          confidence: 'auto-variant-matched',
          pageAvailability: 'out-of-stock',
        }),
      ],
      settings,
      TODAY,
    )
    expect(matched?.status).toBe('WAIT')
    const unconfirmed = recommend(
      ugg,
      [auto(14000, { pageAvailability: 'out-of-stock' })],
      settings,
      TODAY,
    )
    expect(unconfirmed?.status).toBe('BUY_NOW')
    expect(unconfirmed?.reason).toMatch(/page lists it as out of stock/)
  })

  it('still returns null for items no longer being shopped for', () => {
    expect(
      recommend({ ...ugg, status: 'purchased' }, [auto(1)], settings, TODAY, [
        failedCheck(),
      ]),
    ).toBeNull()
  })
})
