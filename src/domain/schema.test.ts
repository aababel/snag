import { fixedClock, makeProduct, makePurchase } from '../shared/test/factories'
import { createSeedData } from './seed'
import { emptyData, parseSnagData, productSchema, taskSchema } from './schema'

describe('parseSnagData', () => {
  it('accepts empty data and the seed dataset', () => {
    expect(parseSnagData(emptyData()).ok).toBe(true)
    expect(parseSnagData(createSeedData(fixedClock)).ok).toBe(true)
  })

  it('survives a JSON round trip', () => {
    const seed = createSeedData(fixedClock)
    const roundTripped = JSON.parse(JSON.stringify(seed)) as unknown
    expect(parseSnagData(roundTripped)).toEqual({ ok: true, value: seed })
  })

  it.each([null, 'text', 42, [], {}, { lists: 'nope' }])(
    'rejects malformed input %j without throwing',
    (input) => {
      expect(parseSnagData(input).ok).toBe(false)
    },
  )

  it('explains where the problem is', () => {
    const data = createSeedData(fixedClock)
    const broken = {
      ...data,
      products: [{ ...data.products[0], referenceCents: 10.5 }],
    }
    const r = parseSnagData(broken)
    expect(r.ok).toBe(false)
    if (!r.ok) expect(r.error).toContain('products.0.referenceCents')
  })

  it('rejects fractional, negative, or string cents', () => {
    for (const bad of [0.5, -100, '100']) {
      const data = {
        ...emptyData(),
        settings: { ...emptyData().settings, budgetCents: bad },
      }
      expect(parseSnagData(data).ok).toBe(false)
    }
  })

  it.each([0, 91, 20.5, '20', null])(
    'rejects a suggestion discount of %j',
    (bad) => {
      const data = {
        ...emptyData(),
        settings: { ...emptyData().settings, suggestionDiscountPercent: bad },
      }
      expect(parseSnagData(data).ok).toBe(false)
    },
  )

  it.each([1, 20, 90])('accepts a suggestion discount of %s', (good) => {
    const data = {
      ...emptyData(),
      settings: { ...emptyData().settings, suggestionDiscountPercent: good },
    }
    expect(parseSnagData(data).ok).toBe(true)
  })

  it('rejects javascript: and other non-http links', () => {
    expect(
      productSchema.safeParse(makeProduct({ url: 'javascript:alert(1)' }))
        .success,
    ).toBe(false)
    expect(
      productSchema.safeParse(makeProduct({ imageUrl: 'data:text/html,hi' }))
        .success,
    ).toBe(false)
    expect(
      productSchema.safeParse(
        makeProduct({ url: 'https://www.nordstrom.com/x' }),
      ).success,
    ).toBe(true)
  })

  it('rejects a consider price below the target', () => {
    expect(
      productSchema.safeParse(
        makeProduct({ targetCents: 5000, considerCents: 4000 }),
      ).success,
    ).toBe(false)
  })

  it('rejects a purchase in the old item-and-discount shape (it must be migrated first)', () => {
    const data = createSeedData(fixedClock)
    const { paidCents, ...rest } = data.purchases[0] as Record<string, unknown>
    const old = { ...rest, itemCents: paidCents, discountCents: 0 }
    expect(parseSnagData({ ...data, purchases: [old] }).ok).toBe(false)
  })

  it('accepts a $0 price paid (a free item) and rejects a negative or fractional one', () => {
    const data = createSeedData(fixedClock)
    const withPaid = (paidCents: unknown) =>
      parseSnagData({
        ...data,
        purchases: [{ ...data.purchases[0], paidCents }, data.purchases[1]],
      }).ok
    expect(withPaid(0)).toBe(true)
    expect(withPaid(null)).toBe(true) // bought, price not recorded
    expect(withPaid(undefined)).toBe(false) // missing is not the same as unknown
    expect(withPaid(-1)).toBe(false)
    expect(withPaid(10.5)).toBe(false)
  })

  it('requires a source note on promotions so guesses are never presented as sales', () => {
    const base = {
      id: 'task_1',
      title: 'Black Friday',
      kind: 'promotion',
      dueOn: '2026-11-27',
      productId: null,
      done: false,
      completedAt: null,
      createdAt: '2026-11-19T12:00:00.000Z',
    }
    expect(taskSchema.safeParse({ ...base, sourceNote: null }).success).toBe(
      false,
    )
    expect(
      taskSchema.safeParse({
        ...base,
        sourceNote: 'Retailer email, 2026-11-15',
      }).success,
    ).toBe(true)
    expect(
      taskSchema.safeParse({ ...base, kind: 'price-check', sourceNote: null })
        .success,
    ).toBe(true)
  })

  describe('integrity', () => {
    const seed = createSeedData(fixedClock)

    it('rejects duplicate ids', () => {
      const dup = { ...seed, products: [...seed.products, seed.products[0]] }
      const r = parseSnagData(dup)
      expect(!r.ok && r.error).toMatch(/duplicate id/i)
    })

    it('rejects products pointing at a missing list', () => {
      const r = parseSnagData({ ...seed, lists: [] })
      expect(!r.ok && r.error).toMatch(/list that does not exist/)
    })

    it('rejects observations and purchases for missing products', () => {
      const orphanObservation = {
        ...seed,
        observations: [
          {
            id: 'observation_1',
            productId: 'product_nope',
            observedCents: 1,
            observedOn: '2026-11-18',
            recordedAt: '2026-11-19T12:00:00.000Z',
          },
        ],
      }
      expect(parseSnagData(orphanObservation).ok).toBe(false)
      const orphanPurchase = {
        ...seed,
        purchases: [
          ...seed.purchases,
          makePurchase({ id: 'purchase_x', productId: 'product_nope' }),
        ],
      }
      expect(parseSnagData(orphanPurchase).ok).toBe(false)
    })

    it('requires purchased products to have exactly one purchase', () => {
      expect(parseSnagData({ ...seed, purchases: [] }).ok).toBe(false)
      const twice = {
        ...seed,
        purchases: [
          ...seed.purchases,
          { ...seed.purchases[0], id: 'purchase_second' },
        ],
      }
      expect(parseSnagData(twice).ok).toBe(false)
    })

    it('rejects a purchase on a product not marked purchased', () => {
      const wanted = seed.products.find((p) => p.status === 'wanted')
      const bad = {
        ...seed,
        purchases: [
          ...seed.purchases,
          makePurchase({ id: 'purchase_y', productId: wanted?.id ?? '' }),
        ],
      }
      expect(parseSnagData(bad).ok).toBe(false)
    })

    it('rejects a task pointing at a missing product', () => {
      const bad = {
        ...seed,
        tasks: [
          {
            id: 'task_1',
            title: 'Check price',
            kind: 'price-check',
            dueOn: null,
            productId: 'product_nope',
            done: false,
            completedAt: null,
            sourceNote: null,
            createdAt: '2026-11-19T12:00:00.000Z',
          },
        ],
      }
      expect(parseSnagData(bad).ok).toBe(false)
    })
  })
})
