import { formatDate } from './dates'
import { formatMoney, type Cents } from './money'
import { considerCeilingCents, latestObservation } from './pricing'
import type { PriceObservation, Product, Settings } from './schema'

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
 * Returns `null` for products that are no longer being shopped for (purchased
 * or skipped): there is nothing to recommend.
 */
export function recommend(
  product: Product,
  observations: readonly PriceObservation[],
  settings: Pick<Settings, 'considerMarginPercent'>,
): Recommendation | null {
  if (product.status !== 'wanted') return null

  const latest = latestObservation(product.id, observations)
  const target = product.targetCents
  const ceiling = considerCeilingCents(product, settings.considerMarginPercent)
  const base = {
    observedCents: latest?.observedCents ?? null,
    targetCents: target,
    considerCents: ceiling,
  }

  if (latest === null) {
    return {
      ...base,
      status: 'UNKNOWN',
      reason: 'No price recorded yet. Add one you have seen to get a verdict.',
    }
  }

  const seen = `${formatMoney(latest.observedCents)} on ${formatDate(latest.observedOn)}`
  if (target === null || ceiling === null) {
    return {
      ...base,
      status: 'UNKNOWN',
      reason: `Last seen at ${seen}. Set a buy target to get a verdict.`,
    }
  }

  if (latest.observedCents <= target) {
    if (product.availability === 'out-of-stock') {
      return {
        ...base,
        status: 'WAIT',
        reason: `Last seen at ${seen}, within your ${formatMoney(target)} target, but it is out of stock. Check back for a restock.`,
      }
    }
    const stockNote =
      product.availability === 'unknown'
        ? ' Confirm it is in stock before you buy.'
        : ''
    return {
      ...base,
      status: 'BUY_NOW',
      reason: `Last seen at ${seen}, at or below your ${formatMoney(target)} target.${stockNote}`,
    }
  }

  if (latest.observedCents <= ceiling) {
    return {
      ...base,
      status: 'CONSIDER',
      reason: `Last seen at ${seen}: ${formatMoney(latest.observedCents - target)} above your ${formatMoney(target)} target, but within ${formatMoney(ceiling)}.`,
    }
  }

  return {
    ...base,
    status: 'WAIT',
    reason: `Last seen at ${seen}, above the ${formatMoney(ceiling)} you would consider. Hold off for a better price.`,
  }
}
