import { DEFAULT_SUGGESTION_DISCOUNT_PERCENT } from './schema'
import { SEED_PRODUCT_LINKS } from './seed'

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value)
}

function isEmptyLink(value: unknown): boolean {
  return (
    value === undefined ||
    value === null ||
    (typeof value === 'string' && value.trim() === '')
  )
}

/**
 * Schema 1 to 2. The seed only applies to fresh installs, so data saved before
 * the retailer links existed has none. Fill a seed product's link from the seed
 * only when it is empty: a link the user entered is never overwritten, and
 * products that are not seed products are left alone. Shapes it does not
 * understand pass through unchanged so the validator can reject them. Pure:
 * it returns new objects and never touches its input.
 */
export function backfillSeedLinks(data: unknown): unknown {
  if (!isRecord(data) || !Array.isArray(data.products)) return data
  return {
    ...data,
    products: data.products.map((product: unknown) => {
      if (!isRecord(product) || typeof product.id !== 'string') return product
      const link = SEED_PRODUCT_LINKS[product.id]
      if (link === undefined || !isEmptyLink(product.url)) return product
      return { ...product, url: link }
    }),
  }
}

/**
 * Schema 2 to 3. Adds the suggested-target discount setting with its default
 * when it is missing. An existing value is kept as is (the validator rejects it
 * if it is out of range). Shapes it does not understand pass through unchanged.
 * Pure.
 */
export function addSuggestionDiscountDefault(data: unknown): unknown {
  if (!isRecord(data) || !isRecord(data.settings)) return data
  if (data.settings.suggestionDiscountPercent !== undefined) return data
  return {
    ...data,
    settings: {
      ...data.settings,
      suggestionDiscountPercent: DEFAULT_SUGGESTION_DISCOUNT_PERCENT,
    },
  }
}
