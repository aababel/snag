import { err, ok, type Result } from '../shared/storage/result'
import { newId, type TokenSource } from './ids'
import { isCents, type Cents } from './money'
import type { Clock } from './pricing'
import {
  describeZodError,
  priceCheckSchema,
  priceObservationSchema,
  type Availability,
  type PriceCheck,
  type PriceCheckFailure,
  type PriceObservation,
} from './schema'

/**
 * Automatic price checks. The page reader (the /api/check-price function) only
 * says what a page showed; everything Snag records from it goes through here so
 * an automatic price is always labelled for what it is: never "live", never
 * "verified", and only "matched" when the page proved the linked variant.
 */

export interface AutoObservationInput {
  productId: string
  priceCents: Cents
  /** The day the page was read (the owner's local date). */
  observedOn: string
  /** The page that was read. */
  checkedUrl: string
  variant: 'matched' | 'not-confirmed'
  /** What the page said about stock; kept on the observation, not on the item. */
  pageAvailability: Availability
  retailer?: string
}

export function createAutoObservation(
  input: AutoObservationInput,
  deps: { clock: Clock; token?: TokenSource },
): Result<PriceObservation, string> {
  if (!isCents(input.priceCents) || input.priceCents === 0) {
    return err('The page price was not a usable amount.')
  }
  const parsed = priceObservationSchema.safeParse({
    id: newId('observation', deps.token),
    productId: input.productId,
    observedCents: input.priceCents,
    observedOn: input.observedOn,
    ...(input.retailer ? { retailer: input.retailer } : {}),
    recordedAt: deps.clock.nowIso(),
    source: 'auto',
    confidence:
      input.variant === 'matched'
        ? 'auto-variant-matched'
        : 'auto-variant-not-confirmed',
    checkedUrl: input.checkedUrl,
    pageAvailability: input.pageAvailability,
  })
  return parsed.success ? ok(parsed.data) : err(describeZodError(parsed.error))
}

export type CheckRecordInput =
  | { productId: string; url: string; observationId: string }
  | {
      productId: string
      url: string
      failureKind: PriceCheckFailure
      reason: string
    }

export function createCheckRecord(
  input: CheckRecordInput,
  deps: { clock: Clock; token?: TokenSource },
): Result<PriceCheck, string> {
  const parsed = priceCheckSchema.safeParse({
    id: newId('check', deps.token),
    productId: input.productId,
    checkedAt: deps.clock.nowIso(),
    url: input.url,
    ...('observationId' in input
      ? { outcome: 'ok', observationId: input.observationId }
      : {
          outcome: 'failed',
          failureKind: input.failureKind,
          reason: input.reason,
        }),
  })
  return parsed.success ? ok(parsed.data) : err(describeZodError(parsed.error))
}

/** The most recent check of a product, successful or not (ties keep insertion order). */
export function latestCheck(
  productId: string,
  checks: readonly PriceCheck[],
): PriceCheck | null {
  let latest: PriceCheck | null = null
  for (const check of checks) {
    if (check.productId !== productId) continue
    if (latest === null || check.checkedAt >= latest.checkedAt) latest = check
  }
  return latest
}

export interface CheckState {
  /** When the last automatic check ran, whatever its outcome. */
  lastCheckedAt: string | null
  /** Set when the last check failed: the last good price is then stale. */
  failure: { kind: PriceCheckFailure; reason: string; at: string } | null
}

export function checkState(
  productId: string,
  checks: readonly PriceCheck[],
): CheckState {
  const latest = latestCheck(productId, checks)
  if (latest === null) return { lastCheckedAt: null, failure: null }
  return {
    lastCheckedAt: latest.checkedAt,
    failure:
      latest.outcome === 'failed' &&
      latest.failureKind !== undefined &&
      latest.reason !== undefined
        ? {
            kind: latest.failureKind,
            reason: latest.reason,
            at: latest.checkedAt,
          }
        : null,
  }
}

/** The label shown beside a price. Deliberately never "live" or "verified". */
export function confidenceLabel(
  observation: Pick<PriceObservation, 'source' | 'confidence'>,
): string {
  if (observation.source === 'manual') return 'Entered by you'
  return observation.confidence === 'auto-variant-matched'
    ? 'Auto-checked, matched your linked variant'
    : 'Auto-checked, variant not confirmed'
}
