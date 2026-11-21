import { fixedClock } from '../shared/test/factories'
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
      [SEED_PRODUCT_IDS.hoodie, 8500, 6800],
      [SEED_PRODUCT_IDS.shorts, 6800, 5400],
      [SEED_PRODUCT_IDS.perfume, 15000, 12000],
      [SEED_PRODUCT_IDS.jeans, 8800, 5500],
      [SEED_PRODUCT_IDS.tank, 3800, 2900],
    ])
  })
})
