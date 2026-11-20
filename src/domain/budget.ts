import { sumCents, type Cents } from './money'
import { savingsCents } from './pricing'
import type { Product, Purchase, Settings } from './schema'

/**
 * The single place totals and budget math happen. Every total is a `Tally`:
 * the cents summed plus how many products could not contribute because the
 * needed price was not set, so callers can say "excludes 2 unpriced items"
 * instead of silently understating.
 */
export interface Tally {
  cents: Cents
  unpricedCount: number
}

/** What was actually paid: item minus discount, plus tax and shipping. */
export function purchaseTotalCents(purchase: Purchase): Cents {
  return (
    purchase.itemCents -
    (purchase.discountCents ?? 0) +
    (purchase.taxCents ?? 0) +
    (purchase.shippingCents ?? 0)
  )
}

/** Item price after discount, before tax and shipping. */
export function purchaseNetItemCents(purchase: Purchase): Cents {
  return purchase.itemCents - (purchase.discountCents ?? 0)
}

function tally(values: readonly (Cents | null)[]): Tally {
  const priced = values.filter((v): v is Cents => v !== null)
  return {
    cents: sumCents(priced),
    unpricedCount: values.length - priced.length,
  }
}

export interface BudgetInput {
  products: readonly Product[]
  purchases: readonly Purchase[]
  settings: Pick<Settings, 'budgetCents'>
}

export interface BudgetSummary {
  /** `null` until the user sets one; never invented. */
  budgetCents: Cents | null
  /** Actual money out the door, including tax and shipping where entered. */
  spentCents: Cents
  purchaseCount: number
  /** Budget minus spent; negative when over. `null` without a budget. */
  budgetRemainingCents: Cents | null
  /** Budget minus spent minus items still to buy at target. */
  budgetAfterPlanCents: Cents | null
  /**
   * Wanted items with no target. They add nothing to `budgetAfterPlanCents`,
   * so that figure is understated by whatever they will cost.
   */
  excludedFromPlanCount: number
  /** Reference prices of every non-skipped product, bought or not. */
  referenceTotal: Tally
  /** Reference prices of items still to buy (excludes tax and shipping). */
  remainingEstimate: Tally
  /** Targets for items still to buy, plus bought items at net price paid. */
  targetTotal: Tally
  /** Targets for items still to buy. */
  remainingAtTarget: Tally
  /** Reference minus target across items still to buy that have both. */
  potentialSavingsCents: Cents
  /** Wanted items with a target but no reference, left out of the savings. */
  savingsUncomparedCount: number
  /** Reference minus net price paid across purchases of priced products. */
  realizedSavingsCents: Cents
}

export function summarizeBudget(input: BudgetInput): BudgetSummary {
  const { products, purchases, settings } = input
  const inPlan = products.filter((p) => p.status !== 'skipped')
  const wanted = products.filter((p) => p.status === 'wanted')
  const productById = new Map(products.map((p) => [p.id, p]))

  const spentCents = sumCents(purchases.map(purchaseTotalCents))
  const remainingAtTarget = tally(wanted.map((p) => p.targetCents))
  const bought = purchases.map((p) => purchaseNetItemCents(p))

  const targetTotalParts = tally(wanted.map((p) => p.targetCents))
  const targetTotal: Tally = {
    cents: targetTotalParts.cents + sumCents(bought),
    unpricedCount: targetTotalParts.unpricedCount,
  }

  const budgetCents = settings.budgetCents
  return {
    budgetCents,
    spentCents,
    purchaseCount: purchases.length,
    budgetRemainingCents:
      budgetCents === null ? null : budgetCents - spentCents,
    budgetAfterPlanCents:
      budgetCents === null
        ? null
        : budgetCents - spentCents - remainingAtTarget.cents,
    excludedFromPlanCount: remainingAtTarget.unpricedCount,
    referenceTotal: tally(inPlan.map((p) => p.referenceCents)),
    remainingEstimate: tally(wanted.map((p) => p.referenceCents)),
    targetTotal,
    remainingAtTarget,
    savingsUncomparedCount: wanted.filter(
      (p) => p.targetCents !== null && p.referenceCents === null,
    ).length,
    potentialSavingsCents: sumCents(
      wanted.map((p) => savingsCents(p.referenceCents, p.targetCents) ?? 0),
    ),
    realizedSavingsCents: sumCents(
      purchases.map((purchase) => {
        const product = productById.get(purchase.productId)
        return (
          savingsCents(
            product?.referenceCents ?? null,
            purchaseNetItemCents(purchase),
          ) ?? 0
        )
      }),
    ),
  }
}
