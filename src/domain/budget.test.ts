import { makeProduct, makePurchase, fixedClock } from '../shared/test/factories'
import {
  purchaseNetItemCents,
  purchaseTotalCents,
  summarizeBudget,
} from './budget'
import { createSeedData } from './seed'

describe('purchaseTotalCents', () => {
  it('is item minus discount plus tax plus shipping', () => {
    expect(
      purchaseTotalCents(
        makePurchase({
          itemCents: 14500,
          discountCents: 500,
          taxCents: 1120,
          shippingCents: 800,
        }),
      ),
    ).toBe(15920)
  })

  it('treats unset parts as zero', () => {
    expect(purchaseTotalCents(makePurchase({ itemCents: 10000 }))).toBe(10000)
  })

  it('net item price excludes tax and shipping', () => {
    expect(
      purchaseNetItemCents(
        makePurchase({ itemCents: 10000, discountCents: 1000, taxCents: 700 }),
      ),
    ).toBe(9000)
  })
})

describe('summarizeBudget with the Christmas 2026 seed', () => {
  const seed = createSeedData(fixedClock)
  const summary = summarizeBudget({
    products: seed.products,
    purchases: seed.purchases,
    settings: seed.settings,
  })

  it('totals reference prices including the backpack: $679.95', () => {
    expect(summary.referenceTotal).toEqual({ cents: 67995, unpricedCount: 0 })
  })

  it('estimates the remaining purchases at reference: $579.95', () => {
    expect(summary.remainingEstimate).toEqual({
      cents: 57995,
      unpricedCount: 0,
    })
  })

  it('totals targets including the backpack as paid: $571.00', () => {
    expect(summary.targetTotal).toEqual({ cents: 57100, unpricedCount: 0 })
  })

  it('counts the backpack as $100.00 spent', () => {
    expect(summary.spentCents).toBe(10000)
    expect(summary.purchaseCount).toBe(1)
  })

  it('reports potential savings of reference minus target on unbought items', () => {
    expect(summary.remainingAtTarget.cents).toBe(47100)
    expect(summary.potentialSavingsCents).toBe(10895)
    expect(summary.realizedSavingsCents).toBe(0)
  })

  it('has no budget unless the user sets one', () => {
    expect(summary.budgetCents).toBeNull()
    expect(summary.budgetRemainingCents).toBeNull()
    expect(summary.budgetAfterPlanCents).toBeNull()
  })
})

describe('summarizeBudget budget math', () => {
  const products = [
    makeProduct({
      id: 'a',
      status: 'purchased',
      referenceCents: 10000,
      targetCents: 8000,
    }),
    makeProduct({ id: 'b', referenceCents: 5000, targetCents: 4000 }),
  ]
  const purchases = [
    makePurchase({
      productId: 'a',
      itemCents: 9000,
      taxCents: 720,
      shippingCents: 500,
    }),
  ]

  it('subtracts spending, including tax and shipping, from the budget', () => {
    const s = summarizeBudget({
      products,
      purchases,
      settings: { budgetCents: 50000 },
    })
    expect(s.spentCents).toBe(10220)
    expect(s.budgetRemainingCents).toBe(39780)
    expect(s.budgetAfterPlanCents).toBe(35780) // minus 4000 still to buy at target
  })

  it('counts wanted items with no target that the plan leaves out', () => {
    const s = summarizeBudget({
      products: [
        ...products,
        makeProduct({ id: 'c', referenceCents: 3000, targetCents: null }),
        makeProduct({ id: 'd', referenceCents: null, targetCents: null }),
        // Skipped and purchased items are not "still to buy".
        makeProduct({ id: 'e', status: 'skipped', targetCents: null }),
      ],
      purchases,
      settings: { budgetCents: 50000 },
    })
    expect(s.excludedFromPlanCount).toBe(2)
    expect(s.budgetAfterPlanCents).toBe(35780)
  })

  it('counts wanted items whose target has no reference to compare with', () => {
    const s = summarizeBudget({
      products: [
        ...products,
        makeProduct({ id: 'c', referenceCents: null, targetCents: 2000 }),
        makeProduct({ id: 'd', referenceCents: 3000, targetCents: null }),
      ],
      purchases,
      settings: { budgetCents: null },
    })
    // Only 'c' has a target but nothing to compare it with; 'd' has no target.
    expect(s.savingsUncomparedCount).toBe(1)
    expect(s.potentialSavingsCents).toBe(1000)
  })

  it('goes negative when over budget', () => {
    const s = summarizeBudget({
      products,
      purchases,
      settings: { budgetCents: 10000 },
    })
    expect(s.budgetRemainingCents).toBe(-220)
  })

  it('realized savings compare reference with the net price paid', () => {
    const s = summarizeBudget({
      products,
      purchases: [
        makePurchase({ productId: 'a', itemCents: 9000, discountCents: 500 }),
      ],
      settings: { budgetCents: null },
    })
    expect(s.realizedSavingsCents).toBe(1500)
  })

  it('never reports negative savings when the price paid beats nothing', () => {
    const s = summarizeBudget({
      products,
      purchases: [makePurchase({ productId: 'a', itemCents: 12000 })],
      settings: { budgetCents: null },
    })
    expect(s.realizedSavingsCents).toBe(0)
  })

  it('excludes skipped products from reference and remaining totals', () => {
    const withSkipped = [
      ...products,
      makeProduct({ id: 'c', status: 'skipped', referenceCents: 99900 }),
    ]
    const s = summarizeBudget({
      products: withSkipped,
      purchases,
      settings: { budgetCents: null },
    })
    expect(s.referenceTotal.cents).toBe(15000)
    expect(s.remainingEstimate.cents).toBe(5000)
  })

  it('reports unpriced items instead of silently understating', () => {
    const s = summarizeBudget({
      products: [
        makeProduct({ id: 'x', referenceCents: null, targetCents: null }),
        makeProduct({ id: 'y', referenceCents: 2000, targetCents: 1500 }),
      ],
      purchases: [],
      settings: { budgetCents: null },
    })
    expect(s.referenceTotal).toEqual({ cents: 2000, unpricedCount: 1 })
    expect(s.remainingAtTarget).toEqual({ cents: 1500, unpricedCount: 1 })
    expect(s.potentialSavingsCents).toBe(500)
  })

  it('handles an empty plan', () => {
    const s = summarizeBudget({
      products: [],
      purchases: [],
      settings: { budgetCents: 100 },
    })
    expect(s.spentCents).toBe(0)
    expect(s.budgetRemainingCents).toBe(100)
  })
})
