import { fixedClock } from '../shared/test/factories'
import {
  addSuggestionDiscountDefault,
  backfillSeedLinks,
  pricePaidFromItemAndDiscount,
  allowUnknownPricePaid,
  addObservationProvenance,
} from './migrations'
import { createSeedData, SEED_PRODUCT_IDS } from './seed'

const seedUrl = (id: string) =>
  createSeedData(fixedClock).products.find((p) => p.id === id)?.url

function dataWith(products: unknown[]) {
  return { lists: [], products, observations: [] }
}

function productsOf(result: unknown): Record<string, unknown>[] {
  return (result as { products: Record<string, unknown>[] }).products
}

describe('backfillSeedLinks (schema 1 to 2)', () => {
  it('fills a missing link on a seed product from the seed', () => {
    const [p] = productsOf(
      backfillSeedLinks(
        dataWith([{ id: SEED_PRODUCT_IDS.ugg, name: 'UGG', color: 'Black' }]),
      ),
    )
    expect(p?.url).toBe(seedUrl(SEED_PRODUCT_IDS.ugg))
    expect(p?.color).toBe('Black')
  })

  it('fills an empty or blank link', () => {
    const result = productsOf(
      backfillSeedLinks(
        dataWith([
          { id: SEED_PRODUCT_IDS.ugg, url: '' },
          { id: SEED_PRODUCT_IDS.shorts, url: '   ' },
        ]),
      ),
    )
    expect(result[0]?.url).toBe(seedUrl(SEED_PRODUCT_IDS.ugg))
    expect(result[1]?.url).toBe(seedUrl(SEED_PRODUCT_IDS.shorts))
  })

  it('keeps a link the user entered', () => {
    const mine = 'https://example.com/my-own-find'
    const [p] = productsOf(
      backfillSeedLinks(dataWith([{ id: SEED_PRODUCT_IDS.ugg, url: mine }])),
    )
    expect(p?.url).toBe(mine)
  })

  it('leaves products that are not seed products untouched', () => {
    const other = { id: 'product_abc', name: 'Mine' }
    const result = productsOf(backfillSeedLinks(dataWith([other])))
    expect(result[0]).toEqual(other)
    expect(result[0]).not.toHaveProperty('url')
  })

  it('does not invent a link for the backpack', () => {
    const [p] = productsOf(
      backfillSeedLinks(dataWith([{ id: SEED_PRODUCT_IDS.backpack }])),
    )
    expect(p).not.toHaveProperty('url')
  })

  it('does not mutate its input', () => {
    const input = dataWith([{ id: SEED_PRODUCT_IDS.ugg }])
    const before = JSON.stringify(input)
    backfillSeedLinks(input)
    expect(JSON.stringify(input)).toBe(before)
  })

  it('passes through shapes it does not understand for the validator to reject', () => {
    expect(backfillSeedLinks(null)).toBeNull()
    expect(backfillSeedLinks('x')).toBe('x')
    const odd = { products: 'nope' }
    expect(backfillSeedLinks(odd)).toEqual(odd)
    const mixed = { products: [null, 3, { id: 7 }] }
    expect(backfillSeedLinks(mixed)).toEqual(mixed)
  })
})

describe('addSuggestionDiscountDefault', () => {
  const old = { budgetCents: null, considerMarginPercent: 15 }

  it('adds the default when the setting is missing', () => {
    expect(addSuggestionDiscountDefault({ settings: old, lists: [] })).toEqual({
      settings: { ...old, suggestionDiscountPercent: 20 },
      lists: [],
    })
  })

  it('keeps a value that is already there', () => {
    const data = { settings: { ...old, suggestionDiscountPercent: 35 } }
    expect(addSuggestionDiscountDefault(data)).toBe(data)
  })

  it('does not touch its input', () => {
    const data = { settings: { ...old } }
    addSuggestionDiscountDefault(data)
    expect(data.settings).toEqual(old)
  })

  it.each([null, 'x', [], {}, { settings: 'x' }])(
    'passes %j through unchanged for the validator to reject',
    (input) => {
      expect(addSuggestionDiscountDefault(input)).toBe(input)
    },
  )
})

describe('pricePaidFromItemAndDiscount (schema 3 to 4)', () => {
  const purchase = (over: Record<string, unknown> = {}) => ({
    id: 'purchase_a',
    productId: 'product_a',
    purchasedOn: '2026-11-01',
    itemCents: 10000,
    discountCents: null,
    taxCents: 825,
    shippingCents: 500,
    returnDeadline: null,
    recordedAt: '2026-11-01T12:00:00.000Z',
    ...over,
  })
  const run = (p: unknown) =>
    (
      pricePaidFromItemAndDiscount({ purchases: [p] }) as {
        purchases: Record<string, unknown>[]
      }
    ).purchases[0]!
  const total = (p: Record<string, unknown>, legacy: boolean) =>
    legacy
      ? (p.itemCents as number) -
        ((p.discountCents as number | null) ?? 0) +
        ((p.taxCents as number | null) ?? 0) +
        ((p.shippingCents as number | null) ?? 0)
      : (p.paidCents as number) +
        ((p.taxCents as number | null) ?? 0) +
        ((p.shippingCents as number | null) ?? 0)

  it('keeps a record with no discount at the same price and total', () => {
    const legacy = purchase()
    const migrated = run(legacy)
    expect(migrated.paidCents).toBe(10000)
    expect(total(migrated, false)).toBe(total(legacy, true))
    expect(migrated).not.toHaveProperty('itemCents')
    expect(migrated).not.toHaveProperty('discountCents')
  })

  it('subtracts the old discount once, so the total paid is unchanged', () => {
    const legacy = purchase({ itemCents: 8800, discountCents: 2000 })
    const migrated = run(legacy)
    expect(migrated.paidCents).toBe(6800)
    expect(total(migrated, false)).toBe(total(legacy, true))
  })

  it('treats a discount equal to the price as a free item', () => {
    const legacy = purchase({ itemCents: 500, discountCents: 500 })
    const migrated = run(legacy)
    expect(migrated.paidCents).toBe(0)
    expect(total(migrated, false)).toBe(total(legacy, true))
  })

  it('keeps every other field exactly as it was', () => {
    const legacy = purchase({
      retailer: 'Nordstrom',
      note: 'gift',
      returnDeadline: '2026-12-01',
    })
    const { paidCents, ...rest } = run(legacy)
    const { itemCents, discountCents, ...before } = legacy
    expect(paidCents).toBe(itemCents)
    expect(discountCents).toBeNull()
    expect(rest).toEqual(before)
  })

  it('does not clamp silently: an impossible discount gives $0 paid and a note saying so', () => {
    const legacy = purchase({ itemCents: 1000, discountCents: 1500 })
    const migrated = run(legacy)
    expect(migrated.paidCents).toBe(0)
    expect(migrated.note).toMatch(/discount.*larger than the item price/i)
    expect(migrated.note).toMatch(/\$10\.00/)
    expect(migrated.note).toMatch(/\$15\.00/)
  })

  it('appends to an existing note instead of replacing it', () => {
    const migrated = run(
      purchase({ itemCents: 1000, discountCents: 1500, note: 'birthday' }),
    )
    expect(migrated.note).toMatch(/^birthday /)
  })

  it('leaves a record already in the new shape alone', () => {
    const current = { id: 'purchase_a', paidCents: 4200 }
    expect(run(current)).toBe(current)
  })

  it('passes shapes it does not understand through for the validator', () => {
    for (const input of [null, 'x', [], {}, { purchases: 'nope' }]) {
      expect(pricePaidFromItemAndDiscount(input)).toBe(input)
    }
    const odd = { id: 'p', itemCents: 'lots', discountCents: null }
    expect(run(odd)).toBe(odd)
  })

  it('does not touch its input', () => {
    const data = { purchases: [purchase({ discountCents: 100 })] }
    const copy = JSON.parse(JSON.stringify(data))
    pricePaidFromItemAndDiscount(data)
    expect(data).toEqual(copy)
  })
})

describe('allowUnknownPricePaid (schema 4 to 5)', () => {
  it('passes schema 4 data through unchanged, including a price paid of $0', () => {
    const data = {
      purchases: [{ id: 'purchase_a', paidCents: 0 }],
      products: [],
    }
    expect(allowUnknownPricePaid(data)).toEqual(data)
  })

  it('leaves shapes it does not understand for the validator', () => {
    expect(allowUnknownPricePaid('nope')).toBe('nope')
    expect(allowUnknownPricePaid(null)).toBeNull()
  })
})

describe('addObservationProvenance (schema 5 to 6)', () => {
  const old = {
    observations: [
      {
        id: 'observation_a',
        productId: 'product_a',
        observedCents: 6800,
        observedOn: '2026-11-18',
        recordedAt: '2026-11-18T12:00:00.000Z',
      },
    ],
  }

  it('marks every saved price as typed in by the owner and starts an empty check log', () => {
    const result = addObservationProvenance(old) as {
      observations: Record<string, unknown>[]
      priceChecks: unknown[]
    }
    expect(result.observations[0]).toEqual({
      ...old.observations[0],
      source: 'manual',
      confidence: 'owner-entered',
    })
    expect(result.priceChecks).toEqual([])
  })

  it('keeps every price, its cents and its order exactly, and never touches the input', () => {
    const frozen = structuredClone(old)
    const many = {
      observations: [
        ...old.observations,
        { ...old.observations[0], id: 'observation_b', observedCents: 6100 },
      ],
    }
    const out = addObservationProvenance(many) as {
      observations: { id: string; observedCents: number }[]
    }
    expect(out.observations.map((o) => [o.id, o.observedCents])).toEqual([
      ['observation_a', 6800],
      ['observation_b', 6100],
    ])
    addObservationProvenance(old)
    expect(old).toEqual(frozen)
  })

  it('is idempotent: provenance already there, or a log already there, is kept', () => {
    const migrated = {
      observations: [
        {
          ...old.observations[0],
          source: 'auto',
          confidence: 'auto-variant-matched',
        },
      ],
      priceChecks: [{ id: 'check_a' }],
    }
    expect(addObservationProvenance(migrated)).toEqual(migrated)
  })

  it('passes shapes it does not understand through for the validator', () => {
    expect(addObservationProvenance('nope')).toBe('nope')
    expect(addObservationProvenance({ observations: 'x' })).toEqual({
      observations: 'x',
      priceChecks: [],
    })
  })
})
