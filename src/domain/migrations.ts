import { formatMoney } from './money'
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

/**
 * Schema 4 to 5. `paidCents` on a purchase may now be `null` (bought, price not
 * recorded). Every schema 4 record is already valid in the new shape, so the
 * data passes through unchanged; the step exists so an older build, which
 * cannot read a `null` price, refuses version 5 data instead of misreading it.
 */
export function allowUnknownPricePaid(data: unknown): unknown {
  return data
}

/**
 * Schema 5 to 6. Every price saved so far was typed in by the owner, so each
 * observation becomes `source: 'manual'`, `confidence: 'owner-entered'`; a
 * value already present is kept. The (new) automatic-check log starts empty.
 * Shapes it does not understand pass through unchanged for the validator. Pure.
 */
export function addObservationProvenance(data: unknown): unknown {
  if (!isRecord(data)) return data
  const observations = Array.isArray(data.observations)
    ? data.observations.map((o: unknown) =>
        isRecord(o)
          ? { source: 'manual', confidence: 'owner-entered', ...o }
          : o,
      )
    : data.observations
  return {
    ...data,
    observations,
    priceChecks: data.priceChecks === undefined ? [] : data.priceChecks,
  }
}

function isCentsNumber(value: unknown): value is number {
  return typeof value === 'number' && Number.isSafeInteger(value) && value >= 0
}

/**
 * Schema 3 to 4. A purchase used to hold an item price and a separate
 * discount; it now holds only the price paid. New price paid = old item price
 * minus old discount, so the total paid (price plus tax and shipping) of every
 * existing purchase is unchanged. A discount larger than the item price was
 * never valid, so only a hand-edited file can hold one; it is not clamped in
 * silence: the price paid becomes $0.00 and the record's note says what the
 * file held. Records already in the new shape, and shapes it does not
 * understand, pass through unchanged for the validator. Pure.
 */
export function pricePaidFromItemAndDiscount(data: unknown): unknown {
  if (!isRecord(data) || !Array.isArray(data.purchases)) return data
  return {
    ...data,
    purchases: data.purchases.map((purchase: unknown) => {
      if (!isRecord(purchase) || !('itemCents' in purchase)) return purchase
      const { itemCents, discountCents, ...rest } = purchase
      const discount = discountCents ?? 0
      if (!isCentsNumber(itemCents) || !isCentsNumber(discount)) {
        return purchase
      }
      if (discount <= itemCents) {
        return { ...rest, paidCents: itemCents - discount }
      }
      const warning = `Snag upgrade: the saved discount (${formatMoney(discount)}) was larger than the item price (${formatMoney(itemCents)}), so the price paid was set to $0.00.`
      const note =
        typeof rest.note === 'string' && rest.note.trim() !== ''
          ? `${rest.note} ${warning}`
          : warning
      return { ...rest, paidCents: 0, note }
    }),
  }
}
