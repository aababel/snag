import {
  counterTokens,
  fixedClock,
  makeProduct,
  makePurchase,
} from '../shared/test/factories'
import {
  canTransition,
  recordPurchase,
  transitionProduct,
  undoPurchase,
} from './productState'

describe('canTransition', () => {
  it('encodes the allowed moves', () => {
    expect(canTransition('wanted', 'purchased')).toBe(true)
    expect(canTransition('wanted', 'skipped')).toBe(true)
    expect(canTransition('skipped', 'wanted')).toBe(true)
    expect(canTransition('purchased', 'wanted')).toBe(true)
    expect(canTransition('purchased', 'skipped')).toBe(false)
    expect(canTransition('skipped', 'purchased')).toBe(false)
  })
})

describe('transitionProduct', () => {
  it('skips and restores a wanted product, bumping updatedAt', () => {
    const clock = { nowIso: () => '2026-12-01T00:00:00.000Z' }
    const skipped = transitionProduct(makeProduct(), 'skipped', clock)
    expect(skipped.ok && skipped.value.status).toBe('skipped')
    expect(skipped.ok && skipped.value.updatedAt).toBe(
      '2026-12-01T00:00:00.000Z',
    )
    if (skipped.ok) {
      const back = transitionProduct(skipped.value, 'wanted', clock)
      expect(back.ok && back.value.status).toBe('wanted')
    }
  })

  it('will not mark purchased without a purchase record', () => {
    const r = transitionProduct(makeProduct(), 'purchased', fixedClock)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toMatch(/record a purchase/i)
  })

  it('will not move a purchased product without undoing the purchase', () => {
    const bought = makeProduct({ status: 'purchased' })
    expect(transitionProduct(bought, 'skipped', fixedClock).ok).toBe(false)
    expect(transitionProduct(bought, 'wanted', fixedClock).ok).toBe(false)
  })

  it('rejects a no-op move', () => {
    expect(transitionProduct(makeProduct(), 'wanted', fixedClock).ok).toBe(
      false,
    )
  })

  it('does not mutate its input', () => {
    const product = makeProduct()
    transitionProduct(product, 'skipped', fixedClock)
    expect(product.status).toBe('wanted')
  })
})

describe('recordPurchase', () => {
  const deps = { clock: fixedClock, token: counterTokens() }

  it('records tax, shipping, discount, and a return deadline', () => {
    const r = recordPurchase(
      makeProduct(),
      {
        purchasedOn: '2026-11-18',
        itemCents: 14500,
        discountCents: 500,
        taxCents: 1120,
        shippingCents: 0,
        returnDeadline: '2026-12-18',
        retailer: 'Nordstrom',
      },
      deps,
    )
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.product.status).toBe('purchased')
      expect(r.value.purchase).toMatchObject({
        productId: 'product_1',
        itemCents: 14500,
        discountCents: 500,
        taxCents: 1120,
        shippingCents: 0,
        returnDeadline: '2026-12-18',
      })
    }
  })

  it('leaves tax and shipping unset (null) rather than estimating them', () => {
    const r = recordPurchase(
      makeProduct(),
      { purchasedOn: null, itemCents: 10000 },
      deps,
    )
    expect(r.ok && r.value.purchase.taxCents).toBeNull()
    expect(r.ok && r.value.purchase.shippingCents).toBeNull()
  })

  it('rejects an already purchased or skipped product', () => {
    const input = { purchasedOn: null, itemCents: 100 }
    expect(
      recordPurchase(makeProduct({ status: 'purchased' }), input, deps).ok,
    ).toBe(false)
    expect(
      recordPurchase(makeProduct({ status: 'skipped' }), input, deps).ok,
    ).toBe(false)
  })

  it('rejects invalid amounts, dates, and an oversized discount', () => {
    const bad = [
      { purchasedOn: null, itemCents: -5 },
      { purchasedOn: null, itemCents: 10.5 },
      { purchasedOn: 'yesterday', itemCents: 100 },
      { purchasedOn: null, itemCents: 100, discountCents: 200 },
      { purchasedOn: null, itemCents: 100, taxCents: -1 },
    ]
    for (const input of bad) {
      expect(recordPurchase(makeProduct(), input, deps).ok).toBe(false)
    }
  })
})

describe('undoPurchase', () => {
  it('returns the product to wanted and drops only its purchase', () => {
    const product = makeProduct({ status: 'purchased' })
    const mine = makePurchase({ id: 'purchase_a', productId: 'product_1' })
    const theirs = makePurchase({ id: 'purchase_b', productId: 'product_2' })
    const r = undoPurchase(product, [mine, theirs], fixedClock)
    expect(r.ok).toBe(true)
    if (r.ok) {
      expect(r.value.product.status).toBe('wanted')
      expect(r.value.purchases).toEqual([theirs])
    }
  })

  it('refuses when nothing was purchased', () => {
    expect(undoPurchase(makeProduct(), [], fixedClock).ok).toBe(false)
  })
})
