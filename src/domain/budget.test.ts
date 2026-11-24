import { makeProduct, makePurchase, fixedClock } from '../shared/test/factories'
import { purchaseTotalCents, summarizeBudget } from './budget'
import { undoPurchase } from './productState'
import { createSeedData } from './seed'

describe('purchaseTotalCents', () => {
  it('is price paid plus tax plus shipping, with nothing subtracted', () => {
    expect(
      purchaseTotalCents(
        makePurchase({ paidCents: 14000, taxCents: 1120, shippingCents: 800 }),
      ),
    ).toBe(15920)
  })

  it('treats unset parts as zero', () => {
    expect(purchaseTotalCents(makePurchase({ paidCents: 10000 }))).toBe(10000)
  })

  it('applies a discount only once: the price paid is already discounted', () => {
    // A $100 item bought for $90: the $90 is typed, and $10 is never subtracted again.
    expect(
      purchaseTotalCents(makePurchase({ paidCents: 9000, taxCents: 700 })),
    ).toBe(9700)
  })
})

describe('summarizeBudget with the Christmas 2026 seed', () => {
  const seed = createSeedData(fixedClock)
  const summary = summarizeBudget({
    products: seed.products,
    purchases: seed.purchases,
    settings: seed.settings,
  })

  // The hoodie is bought, with no reference price and no recorded price paid.
  it('totals reference prices including the backpack: $618.95, leaving out the hoodie', () => {
    expect(summary.referenceTotal).toEqual({ cents: 61895, unpricedCount: 1 })
  })

  it('estimates the remaining purchases at reference: $518.95', () => {
    expect(summary.remainingEstimate).toEqual({
      cents: 51895,
      unpricedCount: 0,
    })
  })

  it('totals targets including the backpack as paid: $503.00', () => {
    expect(summary.targetTotal).toEqual({ cents: 50300, unpricedCount: 0 })
  })

  it('counts the backpack as $100.00 spent and the hoodie as bought, price unknown', () => {
    expect(summary.spentCents).toBe(10000) // nothing is added for the hoodie
    expect(summary.purchaseCount).toBe(2)
    expect(summary.paidUnknownCount).toBe(1)
  })

  it('reports potential savings of reference minus target on unbought items', () => {
    expect(summary.remainingAtTarget.cents).toBe(40300)
    expect(summary.potentialSavingsCents).toBe(11595)
    expect(summary.savedCents).toBe(0) // the backpack: reference $100, paid $100
    expect(summary.savedNotCountedCount).toBe(0) // the hoodie is counted as paid-unknown instead
    expect(summary.toGo).toEqual({
      fullPriceCents: 51895,
      plannedSavingsCents: 11595,
      toGoCents: 40300,
      noTargetCount: 0,
      noReferenceCount: 0,
    })
  })

  it('with no budget set, uses the full price of the list as an automatic budget', () => {
    expect(summary.budgetIsAutomatic).toBe(true)
    expect(summary.budgetCents).toBe(61895) // every priced item at its reference price
    expect(summary.budgetRemainingCents).toBe(61895 - 10000)
    expect(summary.budgetAfterPlanCents).toBe(61895 - 10000 - 40300)
    expect(summary.automaticBudgetUnpricedCount).toBe(1)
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
      paidCents: 9000,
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

  it('counts wanted items with no target at full price, and leaves out items with no reference', () => {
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
    // 'b' (5000 - 1000 planned savings) plus 'c' at its full 3000; 'd' has no
    // reference price, so it is left out and counted.
    expect(s.excludedFromPlanCount).toBe(1)
    expect(s.budgetAfterPlanCents).toBe(50000 - 10220 - 7000)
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

  it('saved is the reference price minus the price paid, item prices only', () => {
    const s = summarizeBudget({
      products,
      purchases: [
        makePurchase({
          productId: 'a',
          paidCents: 8500,
          taxCents: 700,
          shippingCents: 300,
        }),
      ],
      settings: { budgetCents: null },
    })
    expect(s.savedCents).toBe(1500) // tax and shipping do not change it
    expect(s.spentCents).toBe(9500) // but they are in what was spent
    expect(s.savedNotCountedCount).toBe(0)
  })

  it('shows a net overspend as a negative figure instead of clamping it to zero', () => {
    const s = summarizeBudget({
      products,
      purchases: [makePurchase({ productId: 'a', paidCents: 12000 })],
      settings: { budgetCents: null },
    })
    expect(s.savedCents).toBe(-2000)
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

describe('summarizeBudget: purchased items are never double counted', () => {
  const bought = makeProduct({
    id: 'a',
    status: 'purchased',
    referenceCents: 10000,
    targetCents: 8000,
  })
  const toBuy = makeProduct({
    id: 'b',
    referenceCents: 5000,
    targetCents: 4000,
  })
  const purchase = makePurchase({
    productId: 'a',
    paidCents: 8000,
    taxCents: 720,
    shippingCents: 500,
  })
  const settings = { budgetCents: 50000 }

  it('counts the purchase once, as spent, and not again as remaining', () => {
    const s = summarizeBudget({
      products: [bought, toBuy],
      purchases: [purchase],
      settings,
    })
    expect(s.spentCents).toBe(8000 + 720 + 500)
    expect(s.remainingEstimate).toEqual({ cents: 5000, unpricedCount: 0 })
    expect(s.remainingAtTarget).toEqual({ cents: 4000, unpricedCount: 0 })
    expect(s.budgetAfterPlanCents).toBe(50000 - 9220 - 4000)
  })

  it('values a purchased item at the net price paid in the target total', () => {
    const s = summarizeBudget({
      products: [bought, toBuy],
      purchases: [purchase],
      settings,
    })
    expect(s.targetTotal.cents).toBe(8000 + 4000) // not the $80.00 target twice
  })

  it('moves an item back to remaining when its purchase is undone', () => {
    const undone = undoPurchase(bought, [purchase], fixedClock)
    if (!undone.ok) throw new Error(undone.error)
    const s = summarizeBudget({
      products: [undone.value.product, toBuy],
      purchases: undone.value.purchases,
      settings,
    })
    expect(s.spentCents).toBe(0)
    expect(s.purchaseCount).toBe(0)
    expect(s.remainingAtTarget.cents).toBe(8000 + 4000)
    expect(s.savedCents).toBe(0)
  })

  it('with no budget set, falls back to the automatic budget and leaves spending intact', () => {
    const s = summarizeBudget({
      products: [bought, toBuy],
      purchases: [purchase],
      settings: { budgetCents: null },
    })
    expect(s.budgetIsAutomatic).toBe(true)
    expect(s.budgetCents).toBe(10000 + 5000)
    expect(s.spentCents).toBe(9220)
    expect(s.budgetRemainingCents).toBe(15000 - 9220)
  })

  it('counts a purchased item with no reference price as unpriced in the reference total only', () => {
    const noRef = makeProduct({
      id: 'c',
      status: 'purchased',
      referenceCents: null,
      targetCents: null,
    })
    const s = summarizeBudget({
      products: [noRef],
      purchases: [makePurchase({ productId: 'c', paidCents: 2500 })],
      settings: { budgetCents: null },
    })
    expect(s.referenceTotal).toEqual({ cents: 0, unpricedCount: 1 })
    expect(s.remainingEstimate).toEqual({ cents: 0, unpricedCount: 0 })
    expect(s.savedCents).toBe(0)
    expect(s.savedNotCountedCount).toBe(1)
    expect(s.spentCents).toBe(2500)
  })

  it('zero-priced and empty plans stay at zero without error', () => {
    const s = summarizeBudget({
      products: [],
      purchases: [],
      settings: { budgetCents: 0 },
    })
    expect(s.budgetRemainingCents).toBe(0)
    expect(s.budgetAfterPlanCents).toBe(0)
  })
})

describe('summarizeBudget: spent, saved and the to-go subtraction', () => {
  const wanted = (
    id: string,
    referenceCents: number | null,
    targetCents: number | null,
  ) => makeProduct({ id, referenceCents, targetCents })
  const none = { budgetCents: null }

  it('to go is full price minus planned savings, and the three numbers add up', () => {
    const s = summarizeBudget({
      products: [wanted('a', 8800, 5500), wanted('b', 3800, 2900)],
      purchases: [],
      settings: none,
    })
    expect(s.toGo).toEqual({
      fullPriceCents: 12600,
      plannedSavingsCents: 3300 + 900,
      toGoCents: 12600 - 4200,
      noTargetCount: 0,
      noReferenceCount: 0,
    })
    expect(s.toGo.fullPriceCents - s.toGo.plannedSavingsCents).toBe(
      s.toGo.toGoCents,
    )
  })

  it('an item with no target counts at full price with no planned savings, and is counted', () => {
    const s = summarizeBudget({
      products: [
        wanted('a', 8800, 5500),
        wanted('b', 3800, null),
        wanted('c', 1000, null),
      ],
      purchases: [],
      settings: none,
    })
    expect(s.toGo.noTargetCount).toBe(2)
    expect(s.toGo.fullPriceCents).toBe(13600)
    expect(s.toGo.plannedSavingsCents).toBe(3300)
    expect(s.toGo.toGoCents).toBe(10300)
  })

  it('an item with no reference price is left out of everything and is counted', () => {
    const s = summarizeBudget({
      products: [
        wanted('a', 8800, 5500),
        wanted('b', null, 2000),
        wanted('c', null, null),
      ],
      purchases: [],
      settings: none,
    })
    expect(s.toGo.noReferenceCount).toBe(2)
    expect(s.toGo.noTargetCount).toBe(0) // c is left out, not counted as "no target"
    expect(s.toGo.fullPriceCents).toBe(8800)
    expect(s.toGo.toGoCents).toBe(5500)
  })

  it('a target at or above the reference gives no planned savings', () => {
    const s = summarizeBudget({
      products: [wanted('a', 5000, 5000), wanted('b', 5000, 6500)],
      purchases: [],
      settings: none,
    })
    expect(s.toGo.plannedSavingsCents).toBe(0)
    expect(s.toGo.toGoCents).toBe(10000)
    expect(s.toGo.noTargetCount).toBe(0)
  })

  it('purchased and skipped items are not to go', () => {
    const s = summarizeBudget({
      products: [
        wanted('a', 5000, 4000),
        makeProduct({ id: 'b', status: 'purchased', referenceCents: 9000 }),
        makeProduct({ id: 'c', status: 'skipped', referenceCents: 7000 }),
      ],
      purchases: [makePurchase({ productId: 'b', paidCents: 8000 })],
      settings: none,
    })
    expect(s.toGo.fullPriceCents).toBe(5000)
    expect(s.toGo.toGoCents).toBe(4000)
  })

  it('nothing left to buy is all zeros', () => {
    const s = summarizeBudget({ products: [], purchases: [], settings: none })
    expect(s.toGo).toEqual({
      fullPriceCents: 0,
      plannedSavingsCents: 0,
      toGoCents: 0,
      noTargetCount: 0,
      noReferenceCount: 0,
    })
    expect(s.spentCents).toBe(0)
    expect(s.savedCents).toBe(0)
  })

  it('with a budget, "after plan" uses the same to-go figure and spent stays confirmed', () => {
    const s = summarizeBudget({
      products: [
        makeProduct({ id: 'a', status: 'purchased', referenceCents: 10000 }),
        wanted('b', 5000, 4000),
        wanted('c', 3000, null),
      ],
      purchases: [
        makePurchase({ productId: 'a', paidCents: 9000, taxCents: 500 }),
      ],
      settings: { budgetCents: 40000 },
    })
    expect(s.spentCents).toBe(9500)
    expect(s.budgetRemainingCents).toBe(30500) // confirmed: budget minus spent
    expect(s.toGo.toGoCents).toBe(4000 + 3000)
    expect(s.budgetAfterPlanCents).toBe(30500 - 7000) // an estimate
  })

  describe('saved', () => {
    const bought = (
      id: string,
      referenceCents: number | null,
      paid: number,
    ) => ({
      product: makeProduct({ id, status: 'purchased', referenceCents }),
      purchase: makePurchase({
        id: `purchase_${id}`,
        productId: id,
        paidCents: paid,
      }),
    })
    const summarize = (items: ReturnType<typeof bought>[]) =>
      summarizeBudget({
        products: items.map((i) => i.product),
        purchases: items.map((i) => i.purchase),
        settings: none,
      })

    it('is zero with no purchases', () => {
      expect(summarize([]).savedCents).toBe(0)
    })

    it('adds up reference minus price paid across purchased items', () => {
      const s = summarize([bought('a', 8800, 6800), bought('b', 3800, 3400)])
      expect(s.savedCents).toBe(2000 + 400)
      expect(s.savedNotCountedCount).toBe(0)
    })

    it('nets an overspend against savings', () => {
      const s = summarize([bought('a', 8800, 6800), bought('b', 3800, 5300)])
      expect(s.savedCents).toBe(2000 - 1500)
    })

    it('is a negative net when the overspend is larger', () => {
      expect(summarize([bought('a', 1000, 2500)]).savedCents).toBe(-1500)
    })

    it('does not count purchases whose item has no reference price, and says how many', () => {
      const s = summarize([
        bought('a', 8800, 6800),
        bought('b', null, 1000),
        bought('c', 0, 500),
      ])
      expect(s.savedCents).toBe(2000)
      expect(s.savedNotCountedCount).toBe(2)
    })

    it('does not count a purchase whose product no longer exists', () => {
      const s = summarizeBudget({
        products: [],
        purchases: [makePurchase({ productId: 'gone', paidCents: 500 })],
        settings: none,
      })
      expect(s.savedCents).toBe(0)
      expect(s.savedNotCountedCount).toBe(1)
      expect(s.spentCents).toBe(500)
    })
  })
})

describe('summarizeBudget: the automatic budget', () => {
  const item = (
    id: string,
    referenceCents: number | null,
    status: 'wanted' | 'purchased' | 'skipped' = 'wanted',
  ) => makeProduct({ id, referenceCents, status, targetCents: null })

  it('is the sum of every non-skipped item at its reference price, never stored', () => {
    const settings = { budgetCents: null }
    const s = summarizeBudget({
      products: [
        item('a', 8800),
        item('b', 3800),
        item('c', 5000, 'purchased'),
        item('skipped', 99900, 'skipped'),
      ],
      purchases: [makePurchase({ productId: 'c', paidCents: 4000 })],
      settings,
    })
    expect(s.budgetIsAutomatic).toBe(true)
    expect(s.budgetCents).toBe(8800 + 3800 + 5000)
    // Derived each time: the settings object is not touched.
    expect(settings).toEqual({ budgetCents: null })
  })

  it('leaves out items with no reference price and counts them', () => {
    const s = summarizeBudget({
      products: [item('a', 8800), item('b', null), item('c', null)],
      purchases: [],
      settings: { budgetCents: null },
    })
    expect(s.budgetCents).toBe(8800)
    expect(s.automaticBudgetUnpricedCount).toBe(2)
  })

  it('updates as items change', () => {
    const base = { purchases: [], settings: { budgetCents: null } }
    const before = summarizeBudget({ ...base, products: [item('a', 1000)] })
    const after = summarizeBudget({
      ...base,
      products: [item('a', 1000), item('b', 2500)],
    })
    expect(before.budgetCents).toBe(1000)
    expect(after.budgetCents).toBe(3500)
  })

  it('a budget the user set always overrides it', () => {
    const s = summarizeBudget({
      products: [item('a', 8800)],
      purchases: [],
      settings: { budgetCents: 5000 },
    })
    expect(s.budgetIsAutomatic).toBe(false)
    expect(s.budgetCents).toBe(5000)
    expect(s.automaticBudgetUnpricedCount).toBe(0)
  })

  it('a budget of $0 that the user set is theirs, not replaced', () => {
    const s = summarizeBudget({
      products: [item('a', 8800)],
      purchases: [],
      settings: { budgetCents: 0 },
    })
    expect(s.budgetIsAutomatic).toBe(false)
    expect(s.budgetCents).toBe(0)
  })

  it('is $0 for an empty list, so room left is still a figure', () => {
    const s = summarizeBudget({
      products: [],
      purchases: [],
      settings: { budgetCents: null },
    })
    expect(s.budgetCents).toBe(0)
    expect(s.budgetRemainingCents).toBe(0)
  })

  it('keeps confirmed amounts apart from the estimate', () => {
    const s = summarizeBudget({
      products: [
        item('a', 10000, 'purchased'),
        makeProduct({ id: 'b', referenceCents: 5000, targetCents: 4000 }),
      ],
      purchases: [makePurchase({ productId: 'a', paidCents: 9000 })],
      settings: { budgetCents: null },
    })
    expect(s.budgetRemainingCents).toBe(15000 - 9000) // confirmed
    expect(s.budgetAfterPlanCents).toBe(15000 - 9000 - 4000) // estimate
  })
})

describe('a purchase whose price paid is unknown', () => {
  const products = [
    makeProduct({ id: 'a', status: 'purchased', referenceCents: 8500 }),
    makeProduct({ id: 'b', status: 'purchased', referenceCents: 5000 }),
  ]
  const unknown = makePurchase({
    id: 'purchase_a',
    productId: 'a',
    paidCents: null,
    taxCents: 700, // known, but a total around an unknown price is not a figure
    shippingCents: null,
  })
  const known = makePurchase({
    id: 'purchase_b',
    productId: 'b',
    paidCents: 4000,
  })

  it('has no total, instead of a total made of tax alone', () => {
    expect(purchaseTotalCents(unknown)).toBeNull()
    expect(purchaseTotalCents(known)).toBe(4000)
  })

  it('adds nothing to spent or saved, and is counted on its own', () => {
    const s = summarizeBudget({
      products,
      purchases: [unknown, known],
      settings: { budgetCents: null },
    })
    expect(s.spentCents).toBe(4000)
    expect(s.savedCents).toBe(1000) // only the purchase with a known price
    expect(s.purchaseCount).toBe(2)
    expect(s.paidUnknownCount).toBe(1)
    // Not mislabelled as "no reference price"; the product has one.
    expect(s.savedNotCountedCount).toBe(0)
    expect(s.targetTotal.cents).toBe(4000)
  })
})
