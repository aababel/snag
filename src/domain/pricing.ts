import { err, ok, type Result } from '../shared/storage/result'
import { newId, type TokenSource } from './ids'
import { isCents, percentOfCents, type Cents } from './money'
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
