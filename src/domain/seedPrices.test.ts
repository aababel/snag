import { fixedClock } from '../shared/test/factories'
import { summarizeBudget } from './budget'
import { signedSavingsCents } from './pricing'
import { parseSnagData } from './schema'
import { createSeedData, SEED_PRODUCT_IDS } from './seed'

// Owner-entered, 2026-11-20. The Revice reference prices are the regular
// prices; the seed first stored the sale prices ($68.00 and $34.00).
describe('seed reference and target prices', () => {
  const { products } = createSeedData(fixedClock)
  const byId = (id: string) => products.find((p) => p.id === id)

  it('holds the regular price for the two Revice items', () => {
    expect(byId(SEED_PRODUCT_IDS.jeans)?.referenceCents).toBe(8800)
    expect(byId(SEED_PRODUCT_IDS.tank)?.referenceCents).toBe(3800)
  })

  it('leaves every other reference price and all targets untouched', () => {
    const rows = products.map((p) => [p.id, p.referenceCents, p.targetCents])
    expect(rows).toEqual([
      [SEED_PRODUCT_IDS.backpack, 10000, null],
      [SEED_PRODUCT_IDS.ugg, 17495, 14500],
      // MEGA Fit, bought: no reference or target (the old $85.00 was the Perfect Hoodie's).
      [SEED_PRODUCT_IDS.hoodie, null, null],
      [SEED_PRODUCT_IDS.shorts, 6800, 5400],
      [SEED_PRODUCT_IDS.perfume, 15000, 12000],
      [SEED_PRODUCT_IDS.jeans, 8800, 5500],
      [SEED_PRODUCT_IDS.tank, 3800, 2900],
    ])
  })
})

describe('seeded purchases', () => {
  it('the Aritzia MEGA Fit hoodie is bought with the price paid unknown, never invented', () => {
    const data = createSeedData(fixedClock)
    const hoodie = data.products.find((p) => p.id === SEED_PRODUCT_IDS.hoodie)
    const purchase = data.purchases.find(
      (p) => p.productId === SEED_PRODUCT_IDS.hoodie,
    )
    expect(hoodie).toMatchObject({
      name: 'Aritzia Cozy Sweatfleece MEGA Fit Hoodie',
      color: 'Heather Chrome',
      size: 'Small',
      status: 'purchased',
    })
    expect(purchase).toMatchObject({ paidCents: null, purchasedOn: null })
    expect(parseSnagData(data).ok).toBe(true)
  })

  it('the Supreme backpack: reference $100, paid $100, so it saves $0 and totals $100', () => {
    const data = createSeedData(fixedClock)
    const [purchase] = data.purchases
    const backpack = data.products.find(
      (p) => p.id === SEED_PRODUCT_IDS.backpack,
    )
    expect(data.purchases).toHaveLength(2)
    expect(purchase?.paidCents).toBe(10000)
    expect(purchase).not.toHaveProperty('discountCents')
    expect(signedSavingsCents(backpack?.referenceCents ?? null, 10000)).toBe(0)
    expect(summarizeBudget(data).spentCents).toBe(10000)
  })
})
