import { daysBetween, formatDate } from './dates'
import { formatMoney, type Cents } from './money'
import { considerCeilingCents, latestObservation } from './pricing'
import { checkState } from './priceChecks'
import type { PriceCheck, PriceObservation, Product, Settings } from './schema'

export type RecommendationStatus = 'BUY_NOW' | 'CONSIDER' | 'WAIT' | 'UNKNOWN'

export const RECOMMENDATION_LABELS: Record<RecommendationStatus, string> = {
  BUY_NOW: 'Buy now',
  CONSIDER: 'Consider',
  WAIT: 'Wait',
  UNKNOWN: 'Unknown',
}

export interface Recommendation {
  status: RecommendationStatus
  /** Plain-language explanation, always present. */
  reason: string
  observedCents: Cents | null
  targetCents: Cents | null
  considerCents: Cents | null
  /**
   * What the verdict rests on, so the screen can say it plainly. `null` when
   * there is no price at all.
   */
  basis: {
    /** The price came from an automatic page reading, not from the owner. */
    automatic: boolean
    /** An automatic price whose variant the page did not prove. */
    variantNotConfirmed: boolean
    /** The newest automatic check failed, so this is the last good price. */
    stale: boolean
  } | null
}

/** A price older than this many days gets a "recheck" note in its reason. */
export const STALE_PRICE_DAYS = 7

function staleNote(observedOn: string, today: string): string {
  const age = daysBetween(observedOn, today)
  return age > STALE_PRICE_DAYS
    ? ` That price is ${age} days old, so recheck it before you act.`
    : ''
}

function sourceNote(
  latest: PriceObservation,
  failure: { reason: string } | null,
): string {
  let note = ''
  if (latest.source === 'auto') {
    note +=
      latest.confidence === 'auto-variant-matched'
        ? " Snag read this from the store's page, and the page's data matched your linked variant."
        : " Snag read this from the store's page, but it could not confirm the price applies to your size or color, so check the variant before you buy."
    if (latest.pageAvailability === 'out-of-stock') {
      note += ' The page lists it as out of stock.'
    }
  }
  if (failure) {
    note += ` The latest automatic check failed (${failure.reason.replace(/\.$/, '')}), so this is the last good price and may be out of date.`
  }
  return note
}

/**
 * Provisional rules (see docs/DECISIONS.md):
 * - BUY_NOW: latest observed price at or below the buy target, and not known to
 *   be out of stock.
 * - CONSIDER: above target, up to the consider ceiling (target + margin, or the
 *   product's own override).
 * - WAIT: above the ceiling, or at/below target but out of stock.
 * - UNKNOWN: no observed price, or no target to compare against.
 *
 * The category never changes with age; a price older than a week only gets a
 * note saying to recheck it. Likewise a failed automatic check never turns a
 * verdict into UNKNOWN: the last good price is kept and the reason says it is
 * stale. An automatic price whose variant the page did not prove is used, with
 * a note that it may not be the price for the owner's size or color.
 *
 * Returns `null` for products that are no longer being shopped for (purchased
 * or skipped): there is nothing to recommend.
 */
export function recommend(
  product: Product,
  observations: readonly PriceObservation[],
  settings: Pick<Settings, 'considerMarginPercent'>,
  /** Local `YYYY-MM-DD`, passed in so the result never depends on the clock. */
  today: string,
  /** The automatic check log; leave out when there are no automatic checks. */
  checks: readonly PriceCheck[] = [],
): Recommendation | null {
  if (product.status !== 'wanted') return null

  const latest = latestObservation(product.id, observations)
  const target = product.targetCents
  const ceiling = considerCeilingCents(product, settings.considerMarginPercent)
  const failure = checkState(product.id, checks).failure
  const base = {
    observedCents: latest?.observedCents ?? null,
    targetCents: target,
    considerCents: ceiling,
    basis:
      latest === null
        ? null
        : {
            automatic: latest.source === 'auto',
            variantNotConfirmed:
              latest.source === 'auto' &&
              latest.confidence !== 'auto-variant-matched',
            stale: failure !== null,
          },
  }

  if (latest === null) {
    return {
      ...base,
      status: 'UNKNOWN',
      reason: 'No price recorded yet. Add one you have seen to get a verdict.',
    }
  }

  // A matched automatic reading speaks for the item's own variant, so its stock
  // counts; an unconfirmed one might be another size's, so it only gets a note.
  const outOfStock =
    product.availability === 'out-of-stock' ||
    (latest.source === 'auto' &&
      latest.confidence === 'auto-variant-matched' &&
      latest.pageAvailability === 'out-of-stock')
  const seen = `${formatMoney(latest.observedCents)} on ${formatDate(latest.observedOn)}`
  const stale =
    staleNote(latest.observedOn, today) + sourceNote(latest, failure)
  if (target === null || ceiling === null) {
    return {
      ...base,
      status: 'UNKNOWN',
      reason: `Last seen at ${seen}. Set a buy target to get a verdict.${stale}`,
    }
  }

  if (latest.observedCents <= target) {
    if (outOfStock) {
      return {
        ...base,
        status: 'WAIT',
        reason: `Last seen at ${seen}, within your ${formatMoney(target)} target, but it is out of stock. Check back for a restock.${stale}`,
      }
    }
    const stockNote =
      product.availability === 'unknown'
        ? ' Confirm it is in stock before you buy.'
        : ''
    return {
      ...base,
      status: 'BUY_NOW',
      reason: `Last seen at ${seen}, at or below your ${formatMoney(target)} target.${stockNote}${stale}`,
    }
  }

  if (latest.observedCents <= ceiling) {
    const stockWarning = outOfStock
      ? ' It is out of stock, so check for a restock before you plan on it.'
      : ''
    return {
      ...base,
      status: 'CONSIDER',
      reason: `Last seen at ${seen}: ${formatMoney(latest.observedCents - target)} above your ${formatMoney(target)} target, but within ${formatMoney(ceiling)}.${stockWarning}${stale}`,
    }
  }

  return {
    ...base,
    status: 'WAIT',
    reason: `Last seen at ${seen}, above the ${formatMoney(ceiling)} you would consider. Hold off for a better price.${stale}`,
  }
}
