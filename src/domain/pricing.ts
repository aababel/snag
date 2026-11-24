import { formatDate } from './dates'
import { err, ok, type Result } from '../shared/storage/result'
import { newId, type TokenSource } from './ids'
import { formatMoney, isCents, percentOfCents, type Cents } from './money'
import {
  describeZodError,
  priceObservationSchema,
  type PriceObservation,
  type Product,
} from './schema'

/**
 * The four price concepts stay distinct:
 * - reference price: `product.referenceCents` (a yardstick)
 * - observed price: dated `PriceObservation`s (history, never overwritten)
 * - projected sale target: `product.targetCents` (when to buy)
 * - actual purchase total: `Purchase` (see budget.ts)
 */

export interface ObservationInput {
  productId: string
  observedCents: Cents
  /** `YYYY-MM-DD`: the day the price was seen, not the day it was typed in. */
  observedOn: string
  retailer?: string
  note?: string
}

export interface Clock {
  /** ISO 8601 UTC timestamp for "now". */
  nowIso: () => string
}

export function createObservation(
  input: ObservationInput,
  deps: { clock: Clock; token?: TokenSource },
): Result<PriceObservation, string> {
  if (!isCents(input.observedCents)) {
    return err('The price must be a whole number of cents, $0 or more.')
  }
  // A seen price of $0 is a typo or a missing value, never a real price.
  if (input.observedCents === 0) return err('Enter a price more than $0.')
  const candidate = {
    ...input,
    id: newId('observation', deps.token),
    recordedAt: deps.clock.nowIso(),
    source: 'manual' as const,
    confidence: 'owner-entered' as const,
  }
  const parsed = priceObservationSchema.safeParse(candidate)
  return parsed.success ? ok(parsed.data) : err(describeZodError(parsed.error))
}

/**
 * Appends to the history and returns a new array. There is deliberately no
 * update or remove: a correction is a new, later observation.
 */
export function appendObservation(
  history: readonly PriceObservation[],
  observation: PriceObservation,
): Result<PriceObservation[], string> {
  if (history.some((o) => o.id === observation.id)) {
    return err('That price is already in the history.')
  }
  return ok([...history, observation])
}

/** One product's observations, oldest first (ties keep insertion order). */
export function historyFor(
  productId: string,
  observations: readonly PriceObservation[],
): PriceObservation[] {
  return observations
    .map((observation, index) => ({ observation, index }))
    .filter(({ observation }) => observation.productId === productId)
    .sort(
      (a, b) =>
        a.observation.observedOn.localeCompare(b.observation.observedOn) ||
        a.observation.recordedAt.localeCompare(b.observation.recordedAt) ||
        a.index - b.index,
    )
    .map(({ observation }) => observation)
}

/** The most recently seen price (by observation date), or `null`. */
export function latestObservation(
  productId: string,
  observations: readonly PriceObservation[],
): PriceObservation | null {
  return historyFor(productId, observations).at(-1) ?? null
}

export function lowestObservation(
  productId: string,
  observations: readonly PriceObservation[],
): PriceObservation | null {
  let lowest: PriceObservation | null = null
  for (const o of historyFor(productId, observations)) {
    if (lowest === null || o.observedCents < lowest.observedCents) lowest = o
  }
  return lowest
}

/**
 * The highest price at which CONSIDER still applies: the product's own override,
 * else target plus the margin. `null` when there is no target to anchor on.
 */
export function considerCeilingCents(
  product: Pick<Product, 'targetCents' | 'considerCents'>,
  marginPercent: number,
): Cents | null {
  if (product.targetCents === null) return null
  const fromMargin =
    product.targetCents + percentOfCents(product.targetCents, marginPercent)
  // Never let an override sit below the target; that would hide BUY NOW.
  return Math.max(product.considerCents ?? fromMargin, product.targetCents)
}

/** Reference minus price, floored at zero; `null` if either side is unknown. */
export function savingsCents(
  referenceCents: Cents | null,
  priceCents: Cents | null,
): Cents | null {
  if (referenceCents === null || priceCents === null) return null
  return Math.max(0, referenceCents - priceCents)
}

/**
 * How much less (positive) or more (negative) you paid than the reference
 * price. `null` when there is no usable reference: a missing one, or $0, which
 * cannot stand in for what an item usually costs. The one place a purchase's
 * saving is calculated.
 */
export function signedSavingsCents(
  referenceCents: Cents | null,
  paidCents: Cents,
): number | null {
  if (referenceCents === null || referenceCents === 0) return null
  return referenceCents - paidCents
}

export const MIN_SUGGESTION_DISCOUNT_PERCENT = 1
export const MAX_SUGGESTION_DISCOUNT_PERCENT = 90
/** Observations needed before the lowest seen price is mentioned. */
export const LOWEST_SEEN_HINT_MIN_OBSERVATIONS = 3

export interface TargetSuggestion {
  /** The suggested buy target, or `null` when there is nothing to base one on. */
  cents: Cents | null
  /** Plain-language explanation, always present. */
  reason: string
  /** Information only; never feeds `cents`. Set with 3 or more observations. */
  lowestSeen: { cents: Cents; observedOn: string } | null
}

/**
 * A starting point for a buy target: the reference price minus a percentage,
 * rounded half up to a whole cent (the same rule as the consider ceiling). It
 * is a suggestion, not a prediction of any sale. With 3 or more observations
 * the lowest price seen is reported alongside, as information only.
 */
export function suggestTarget(
  product: Pick<Product, 'id' | 'referenceCents'>,
  observations: readonly PriceObservation[],
  discountPercent: number,
): TargetSuggestion {
  if (
    !Number.isInteger(discountPercent) ||
    discountPercent < MIN_SUGGESTION_DISCOUNT_PERCENT ||
    discountPercent > MAX_SUGGESTION_DISCOUNT_PERCENT
  ) {
    throw new RangeError('discountPercent must be a whole number from 1 to 90')
  }
  if (product.referenceCents === null) {
    return {
      cents: null,
      reason: 'Add a reference price to get a suggested target.',
      lowestSeen: null,
    }
  }
  const reference = product.referenceCents
  // At least one cent, so a tiny reference never suggests a $0 target.
  const cents = Math.max(
    1,
    reference - percentOfCents(reference, discountPercent),
  )

  const history = historyFor(product.id, observations)
  const lowest =
    history.length >= LOWEST_SEEN_HINT_MIN_OBSERVATIONS
      ? lowestObservation(product.id, observations)
      : null
  const lowestSeen = lowest
    ? { cents: lowest.observedCents, observedOn: lowest.observedOn }
    : null

  let reason = `Reference price ${formatMoney(reference)} minus ${discountPercent}%.`
  if (lowestSeen) {
    reason += ` For information, the lowest price you have seen is ${formatMoney(lowestSeen.cents)} on ${formatDate(lowestSeen.observedOn)}.`
  }
  return { cents, reason, lowestSeen }
}
