import { fixedClock } from '../shared/test/factories'
import { addSuggestionDiscountDefault, backfillSeedLinks } from './migrations'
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
          { id: SEED_PRODUCT_IDS.hoodie, url: '' },
          { id: SEED_PRODUCT_IDS.shorts, url: '   ' },
        ]),
      ),
    )
    expect(result[0]?.url).toBe(seedUrl(SEED_PRODUCT_IDS.hoodie))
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
