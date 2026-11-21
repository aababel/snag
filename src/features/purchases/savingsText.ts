import { signedSavingsCents } from '../../domain'
import { formatMoney, type Cents } from '../../domain/money'

/**
 * One sentence comparing what was paid with the reference price. The numbers
 * come from `signedSavingsCents`; this only words them.
 */
export function describeSavings(
  referenceCents: Cents | null,
  paidCents: Cents,
): string {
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
