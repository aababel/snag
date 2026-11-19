import { makeObservation, makeProduct } from '../shared/test/factories'
import { recommend } from './recommendation'

const settings = { considerMarginPercent: 15 }
// target 14500 -> consider ceiling 16675
const ugg = makeProduct({ id: 'product_1', targetCents: 14500 })
const seen = (observedCents: number, observedOn = '2026-11-18') =>
  makeObservation({ productId: 'product_1', observedCents, observedOn })

describe('recommend', () => {
  it('is BUY_NOW at exactly the target', () => {
    const r = recommend(ugg, [seen(14500)], settings)
    expect(r?.status).toBe('BUY_NOW')
    expect(r?.reason).toContain('$145.00')
  })

  it('is BUY_NOW below the target', () => {
    expect(recommend(ugg, [seen(12000)], settings)?.status).toBe('BUY_NOW')
  })

  it('is CONSIDER one cent above the target', () => {
    const r = recommend(ugg, [seen(14501)], settings)
    expect(r?.status).toBe('CONSIDER')
    expect(r?.reason).toContain('$0.01 above')
  })

  it('is CONSIDER at exactly the ceiling', () => {
    expect(recommend(ugg, [seen(16675)], settings)?.status).toBe('CONSIDER')
  })

  it('is WAIT one cent above the ceiling', () => {
    const r = recommend(ugg, [seen(16676)], settings)
    expect(r?.status).toBe('WAIT')
    expect(r?.reason).toContain('$166.75')
  })

  it('honours a per-product consider price', () => {
    const generous = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      considerCents: 20000,
    })
    expect(recommend(generous, [seen(19999)], settings)?.status).toBe(
      'CONSIDER',
    )
    expect(recommend(generous, [seen(20001)], settings)?.status).toBe('WAIT')
  })

  it('honours a different global margin', () => {
    expect(
      recommend(ugg, [seen(15950)], { considerMarginPercent: 10 })?.status,
    ).toBe('CONSIDER')
    expect(
      recommend(ugg, [seen(15951)], { considerMarginPercent: 10 })?.status,
    ).toBe('WAIT')
  })

  it('is UNKNOWN without any observed price, and says how to fix it', () => {
    const r = recommend(ugg, [], settings)
    expect(r?.status).toBe('UNKNOWN')
    expect(r?.reason).toMatch(/no price recorded/i)
    expect(r?.observedCents).toBeNull()
  })

  it('is UNKNOWN when there is a price but no target', () => {
    const noTarget = makeProduct({ id: 'product_1', targetCents: null })
    const r = recommend(noTarget, [seen(9999)], settings)
    expect(r?.status).toBe('UNKNOWN')
    expect(r?.reason).toContain('$99.99')
  })

  it('judges by the latest observation, not the cheapest', () => {
    const history = [seen(12000, '2026-11-01'), seen(18000, '2026-11-18')]
    expect(recommend(ugg, history, settings)?.status).toBe('WAIT')
  })

  it('never returns BUY_NOW for an out-of-stock item', () => {
    const oos = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'out-of-stock',
    })
    const r = recommend(oos, [seen(10000)], settings)
    expect(r?.status).toBe('WAIT')
    expect(r?.reason).toMatch(/out of stock/i)
  })

  it('keeps CONSIDER and WAIT for out-of-stock items above target', () => {
    const oos = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'out-of-stock',
    })
    expect(recommend(oos, [seen(15000)], settings)?.status).toBe('CONSIDER')
  })

  it('allows BUY_NOW when stock is unknown but asks to confirm', () => {
    const unsure = makeProduct({
      id: 'product_1',
      targetCents: 14500,
      availability: 'unknown',
    })
    const r = recommend(unsure, [seen(14000)], settings)
    expect(r?.status).toBe('BUY_NOW')
    expect(r?.reason).toMatch(/confirm it is in stock/i)
  })

  it('returns null for purchased and skipped products', () => {
    for (const status of ['purchased', 'skipped'] as const) {
      const done = makeProduct({ id: 'product_1', status })
      expect(recommend(done, [seen(1)], settings)).toBeNull()
    }
  })

  it('includes the observation date in the reason', () => {
    expect(
      recommend(ugg, [seen(14500, '2026-11-17')], settings)?.reason,
    ).toContain('Nov 17, 2026')
  })
})
