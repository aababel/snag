import type { Clock } from '../../domain/pricing'
import type { PriceObservation, Product, Purchase } from '../../domain/schema'

export const FIXED_NOW = '2026-11-19T12:00:00.000Z'

export const fixedClock: Clock = { nowIso: () => FIXED_NOW }

/** Deterministic token source: "t1", "t2", ... */
export function counterTokens(): () => string {
  let n = 0
  return () => `t${++n}`
}

export function makeProduct(overrides: Partial<Product> = {}): Product {
  return {
    id: 'product_1',
    listId: 'list_1',
    name: 'Test product',
    referenceCents: 10000,
    targetCents: 8000,
    considerCents: null,
    availability: 'in-stock',
    status: 'wanted',
    createdAt: FIXED_NOW,
    updatedAt: FIXED_NOW,
    ...overrides,
  }
}

let observationCounter = 0
export function makeObservation(
  overrides: Partial<PriceObservation> = {},
): PriceObservation {
  observationCounter += 1
  return {
    id: `observation_${observationCounter}`,
    productId: 'product_1',
    observedCents: 9000,
    observedOn: '2026-11-18',
    recordedAt: FIXED_NOW,
    source: 'manual',
    confidence: 'owner-entered',
    ...overrides,
  }
}

export function makePurchase(overrides: Partial<Purchase> = {}): Purchase {
  return {
    id: 'purchase_1',
    productId: 'product_1',
    purchasedOn: '2026-11-18',
    paidCents: 10000,
    taxCents: null,
    shippingCents: null,
    returnDeadline: null,
    recordedAt: FIXED_NOW,
    ...overrides,
  }
}
