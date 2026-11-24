import { fixedClock } from '../shared/test/factories'
import { createSeedData, SEED_PRODUCT_IDS } from './seed'

// These are copied verbatim from the owner's request. Do not normalise them:
// the query strings select the colour and variant.
const EXPECTED: Record<string, string | undefined> = {
  [SEED_PRODUCT_IDS.ugg]:
    'https://www.nordstrom.com/s/ugg-classic-ultra-mini-platform-boot-women/7267060?origin=keywordsearch-personalizedsort&breadcrumb=Home%2FAll+Results&color=44444ASMBS',
  // The MEGA Fit link has not been supplied; the Perfect Hoodie link is gone.
  [SEED_PRODUCT_IDS.hoodie]: undefined,
  [SEED_PRODUCT_IDS.shorts]:
    'https://skims.com/products/cotton-fleece-long-short-light-heather-grey',
  [SEED_PRODUCT_IDS.perfume]:
    'https://www.sephora.com/product/kayali-yum-boujee-marshmallow-81-eau-de-parfum-intense-P512856',
  [SEED_PRODUCT_IDS.jeans]:
    'https://www.revicedenim.com/products/tlc-optical-white?variant=42258800705559',
  [SEED_PRODUCT_IDS.tank]:
    'https://www.revicedenim.com/products/westside-tank-oakland?variant=42010074021911',
  [SEED_PRODUCT_IDS.backpack]: undefined,
}

describe('seed product links', () => {
  it('gives each product exactly its link, and the purchased backpack and hoodie none', () => {
    const { products } = createSeedData(fixedClock)
    expect(products).toHaveLength(Object.keys(EXPECTED).length)
    for (const product of products) {
      expect(product.url, product.name).toBe(EXPECTED[product.id])
    }
  })

  it('leaves the other seed fields as they were', () => {
    const ugg = createSeedData(fixedClock).products.find(
      (p) => p.id === SEED_PRODUCT_IDS.ugg,
    )
    expect(ugg).toMatchObject({
      retailer: 'Nordstrom',
      referenceCents: 17495,
      targetCents: 14500,
    })
    const hoodie = createSeedData(fixedClock).products.find(
      (p) => p.id === SEED_PRODUCT_IDS.hoodie,
    )
    expect(hoodie?.retailer).toBeUndefined()
  })
})
