import { sumCents, type Cents } from './money'
import { savingsCents, signedSavingsCents } from './pricing'
import type { Product, Purchase, Settings, SnagData } from './schema'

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

/**
 * What was actually paid: the price paid plus tax and shipping. `null` when the
 * price paid was not recorded: a total built from tax and shipping alone would
 * look like a real figure, so there is none.
 */
export function purchaseTotalCents(purchase: Purchase): Cents | null {
  if (purchase.paidCents === null) return null
  return (
    purchase.paidCents +
    (purchase.taxCents ?? 0) +
    (purchase.shippingCents ?? 0)
  )
}

function tally(values: readonly (Cents | null)[]): Tally {
  const priced = values.filter((v): v is Cents => v !== null)
  return {
    cents: sumCents(priced),
    unpricedCount: values.length - priced.length,
  }
}

/**
 * What is left to buy, as a subtraction that adds up on screen:
 * `fullPriceCents - plannedSavingsCents = toGoCents`.
 * Over unpurchased wanted items only. Items with no reference price are left
 * out of all three (and counted). An item with no target counts at its full
 * reference price with no planned savings (and is counted). A target at or
 * above the reference saves nothing.
 */
export interface ToGo {
  /** Sum of the reference prices. */
  fullPriceCents: Cents
  /** Sum of reference minus target where the target is below the reference. */
  plannedSavingsCents: Cents
  toGoCents: Cents
  /** Counted at full price because they have no target. */
  noTargetCount: number
  /** Left out because they have no reference price. */
  noReferenceCount: number
}

export interface BudgetInput {
  products: readonly Product[]
  purchases: readonly Purchase[]
  settings: Pick<Settings, 'budgetCents'>
}

export interface BudgetSummary {
  /**
   * The budget in force: the one the owner set, otherwise the automatic budget
   * (the full reference price of every non-skipped item), derived on every
   * call and never stored.
   */
  budgetCents: Cents
  /** True when `budgetCents` is the automatic one, not a limit the owner chose. */
  budgetIsAutomatic: boolean
  /** Items left out of the automatic budget for want of a reference price. */
  automaticBudgetUnpricedCount: number
  /** Actual money out the door, including tax and shipping where entered. */
  spentCents: Cents
  purchaseCount: number
  /** Purchases with no recorded price paid; left out of spent, saved and totals. */
  paidUnknownCount: number
  /** Budget minus spent; negative when over. Confirmed money only. */
  budgetRemainingCents: Cents
  /** Budget minus spent minus `toGo.toGoCents`. An estimate; `spent` is not. */
  budgetAfterPlanCents: Cents
  /**
   * Wanted items with no reference price. They add nothing to `toGo`, so
   * `budgetAfterPlanCents` is understated by whatever they will cost.
   */
  excludedFromPlanCount: number
  toGo: ToGo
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
  /**
   * Reference minus price paid, summed over purchases whose product has a
   * reference price (item prices only, no tax or shipping). Negative when you
   * paid more than the reference prices in total.
   */
  savedCents: number
  /** Purchases left out of `savedCents` because there is no reference price. */
  savedNotCountedCount: number
}

function computeToGo(wanted: readonly Product[]): ToGo {
  let fullPriceCents = 0
  let plannedSavingsCents = 0
  let noTargetCount = 0
  let noReferenceCount = 0
  for (const product of wanted) {
    const reference = product.referenceCents
    if (reference === null) {
      noReferenceCount += 1
      continue
    }
    fullPriceCents += reference
    const target = product.targetCents
    if (target === null) noTargetCount += 1
    else if (target < reference) plannedSavingsCents += reference - target
  }
  return {
    fullPriceCents,
    plannedSavingsCents,
    toGoCents: fullPriceCents - plannedSavingsCents,
    noTargetCount,
    noReferenceCount,
  }
}

export function summarizeBudget(input: BudgetInput): BudgetSummary {
  const { products, purchases, settings } = input
  const inPlan = products.filter((p) => p.status !== 'skipped')
  const wanted = products.filter((p) => p.status === 'wanted')
  const productById = new Map(products.map((p) => [p.id, p]))

  const totals = purchases.map(purchaseTotalCents)
  const spentCents = sumCents(totals.filter((v): v is Cents => v !== null))
  const remainingAtTarget = tally(wanted.map((p) => p.targetCents))
  const bought = purchases
    .map((p) => p.paidCents)
    .filter((v): v is Cents => v !== null)

  const targetTotalParts = tally(wanted.map((p) => p.targetCents))
  const targetTotal: Tally = {
    cents: targetTotalParts.cents + sumCents(bought),
    unpricedCount: targetTotalParts.unpricedCount,
  }

  const toGo = computeToGo(wanted)
  // A purchase with no recorded price is not "no reference price"; it is
  // counted on its own (`paidUnknownCount`), never as a saving.
  const saved = purchases
    .filter((purchase) => purchase.paidCents !== null)
    .map((purchase) =>
      signedSavingsCents(
        productById.get(purchase.productId)?.referenceCents ?? null,
        purchase.paidCents as Cents,
      ),
    )

  const referenceTotal = tally(inPlan.map((p) => p.referenceCents))
  const budgetIsAutomatic = settings.budgetCents === null
  const budgetCents = settings.budgetCents ?? referenceTotal.cents
  return {
    budgetCents,
    budgetIsAutomatic,
    automaticBudgetUnpricedCount: budgetIsAutomatic
      ? referenceTotal.unpricedCount
      : 0,
    spentCents,
    purchaseCount: purchases.length,
    paidUnknownCount: totals.filter((v) => v === null).length,
    budgetRemainingCents: budgetCents - spentCents,
    budgetAfterPlanCents: budgetCents - spentCents - toGo.toGoCents,
    excludedFromPlanCount: toGo.noReferenceCount,
    toGo,
    referenceTotal,
    remainingEstimate: tally(wanted.map((p) => p.referenceCents)),
    targetTotal,
    remainingAtTarget,
    savingsUncomparedCount: wanted.filter(
      (p) => p.targetCents !== null && p.referenceCents === null,
    ).length,
    potentialSavingsCents: sumCents(
      wanted.map((p) => savingsCents(p.referenceCents, p.targetCents) ?? 0),
    ),
    savedCents: sumCents(saved.filter((v): v is number => v !== null)),
    savedNotCountedCount: saved.filter((v) => v === null).length,
  }
}

/**
 * The same figures as `summarizeBudget`, for one list: its products and the
 * purchases of those products only. There is no second implementation of the
 * math; this only filters.
 */
export function budgetForList(data: SnagData, listId: string): BudgetSummary {
  const products = data.products.filter((p) => p.listId === listId)
  const ids = new Set(products.map((p) => p.id))
  return summarizeBudget({
    products,
    purchases: data.purchases.filter((p) => ids.has(p.productId)),
    settings: data.settings,
  })
}
