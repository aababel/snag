import type { Clock } from './pricing'
import {
  DEFAULT_SETTINGS,
  type Product,
  type Purchase,
  type SnagData,
} from './schema'

/**
 * Christmas 2026 starter data from docs/PRODUCT_REQUIREMENTS.md. The prices are
 * historical planning prices, not live prices. There are deliberately no price
 * observations, so every unpurchased item starts as UNKNOWN until the user
 * records a price they have actually seen. Ids are fixed so seeding is
 * idempotent and recognisable.
 */
export const SEED_LIST_ID = 'list_christmas-2026'

export const SEED_PRODUCT_IDS = {
  backpack: 'product_seed-supreme-fleece-backpack',
  ugg: 'product_seed-ugg-classic-ultra-mini-platform',
  hoodie: 'product_seed-aritzia-cozy-sweatfleece-hoodie',
  shorts: 'product_seed-skims-cotton-fleece-long-short',
  perfume: 'product_seed-kayali-yum-boujee-marshmallow-81',
  jeans: 'product_seed-revice-tlc-jeans',
  tank: 'product_seed-revice-westside-tank',
} as const

/**
 * Retailer listing links, verbatim as the owner supplied them: the query
 * strings select the colour and variant, so nothing here may be trimmed or
 * normalised. The purchased backpack has none. Also used by the schema 1 to 2
 * migration to fill links on already-saved seed products.
 */
export const SEED_PRODUCT_LINKS: Readonly<Record<string, string>> = {
  [SEED_PRODUCT_IDS.ugg]:
    'https://www.nordstrom.com/s/ugg-classic-ultra-mini-platform-boot-women/7267060?origin=keywordsearch-personalizedsort&breadcrumb=Home%2FAll+Results&color=44444ASMBS',
  [SEED_PRODUCT_IDS.hoodie]:
    'https://www.aritzia.com/us/en/product/cozy-sweatfleece-perfect-hoodie/116209.html?color=4425',
  [SEED_PRODUCT_IDS.shorts]:
    'https://skims.com/products/cotton-fleece-long-short-light-heather-grey',
  [SEED_PRODUCT_IDS.perfume]:
    'https://www.sephora.com/product/kayali-yum-boujee-marshmallow-81-eau-de-parfum-intense-P512856',
  [SEED_PRODUCT_IDS.jeans]:
    'https://www.revicedenim.com/products/tlc-optical-white?variant=42258800705559',
  [SEED_PRODUCT_IDS.tank]:
    'https://www.revicedenim.com/products/westside-tank-oakland?variant=42010074021911',
}

export function createSeedData(clock: Clock): SnagData {
  const now = clock.nowIso()
  const base = {
    listId: SEED_LIST_ID,
    considerCents: null,
    availability: 'unknown',
    createdAt: now,
    updatedAt: now,
  } as const

  const products: Product[] = [
    {
      ...base,
      id: SEED_PRODUCT_IDS.backpack,
      name: 'Supreme Fleece Backpack',
      referenceCents: 10000,
      targetCents: null,
      status: 'purchased',
    },
    {
      ...base,
      id: SEED_PRODUCT_IDS.ugg,
      url: SEED_PRODUCT_LINKS[SEED_PRODUCT_IDS.ugg],
      name: 'UGG Classic Ultra Mini Platform',
      color: 'Chestnut',
      size: "Women's 7",
      retailer: 'Nordstrom',
      notes: 'Nordstrom is the preferred retailer for this one.',
      referenceCents: 17495,
      targetCents: 14500,
      status: 'wanted',
    },
    {
      ...base,
      id: SEED_PRODUCT_IDS.hoodie,
      url: SEED_PRODUCT_LINKS[SEED_PRODUCT_IDS.hoodie],
      name: 'Aritzia Cozy Sweatfleece Perfect Hoodie',
      color: 'Heather Chrome',
      size: 'Small',
      referenceCents: 8500,
      targetCents: 6800,
      status: 'wanted',
    },
    {
      ...base,
      id: SEED_PRODUCT_IDS.shorts,
      url: SEED_PRODUCT_LINKS[SEED_PRODUCT_IDS.shorts],
      name: 'SKIMS Cotton Fleece Long Short',
      color: 'Light Heather Grey',
      size: 'Small',
      referenceCents: 6800,
      targetCents: 5400,
      status: 'wanted',
    },
    {
      ...base,
      id: SEED_PRODUCT_IDS.perfume,
      url: SEED_PRODUCT_LINKS[SEED_PRODUCT_IDS.perfume],
      name: 'KAYALI Yum Boujee Marshmallow | 81',
      size: '3.4 oz / 100 mL',
      referenceCents: 15000,
      targetCents: 12000,
      status: 'wanted',
    },
    {
      ...base,
      id: SEED_PRODUCT_IDS.jeans,
      url: SEED_PRODUCT_LINKS[SEED_PRODUCT_IDS.jeans],
      name: 'Revice TLC Jeans',
      color: 'Optical White',
      size: '26',
      // Regular price; the $68.00 first stored here was a sale price.
      referenceCents: 8800,
      targetCents: 5500,
      status: 'wanted',
    },
    {
      ...base,
      id: SEED_PRODUCT_IDS.tank,
      url: SEED_PRODUCT_LINKS[SEED_PRODUCT_IDS.tank],
      name: 'Revice Westside Tank',
      color: 'Oakland',
      // Size is not decided yet; left unset rather than guessed.
      // Regular price; the $34.00 first stored here was a sale price.
      referenceCents: 3800,
      targetCents: 2900,
      status: 'wanted',
    },
  ]

  const backpackPurchase: Purchase = {
    id: 'purchase_seed-supreme-fleece-backpack',
    productId: SEED_PRODUCT_IDS.backpack,
    // The purchase date was not provided; unknown rather than invented.
    purchasedOn: null,
    itemCents: 10000,
    discountCents: null,
    taxCents: null,
    shippingCents: null,
    returnDeadline: null,
    recordedAt: now,
  }

  return {
    lists: [
      {
        id: SEED_LIST_ID,
        name: 'Christmas 2026',
        occasion: 'Christmas',
        createdAt: now,
      },
    ],
    products,
    observations: [],
    purchases: [backpackPurchase],
    tasks: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}
