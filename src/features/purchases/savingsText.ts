import { signedSavingsCents } from '../../domain'
import { formatMoney, type Cents } from '../../domain/money'

/**
 * One sentence comparing what was paid with the reference price. The numbers
 * come from `signedSavingsCents`; this only words them.
 */
export function describeSavings(
  referenceCents: Cents | null,
  paidCents: Cents | null,
): string {
  if (paidCents === null) {
    return "The price paid was not recorded, so savings can't be calculated"
  }
  const delta = signedSavingsCents(referenceCents, paidCents)
  if (delta === null || referenceCents === null) {
    return "No reference price set, so savings can't be calculated"
  }
  const reference = formatMoney(referenceCents)
  if (delta > 0) {
    return `You saved ${formatMoney(delta)} compared to the ${reference} reference price`
  }
  if (delta < 0) {
    return `${formatMoney(-delta)} over the ${reference} reference price`
  }
  return `You paid the ${reference} reference price, so nothing saved`
}

/**
 * The short saving line for a purchased card, or `null` when there is no
 * usable reference price. Same calculation as `describeSavings`.
 */
export function describePurchasedSaving(
  referenceCents: Cents | null,
  paidCents: Cents | null,
): string | null {
  if (paidCents === null) return null
  const delta = signedSavingsCents(referenceCents, paidCents)
  if (delta === null || referenceCents === null) return null
  if (delta > 0) {
    return `Saved ${formatMoney(delta)} vs ${formatMoney(referenceCents)}`
  }
  if (delta < 0) return `${formatMoney(-delta)} over the reference price`
  return 'Paid the reference price'
}
