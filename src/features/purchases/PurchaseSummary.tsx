import { purchaseTotalCents, type Purchase } from '../../domain'
import type { Cents } from '../../domain/money'
import { formatDate } from '../../domain/dates'
import { Money } from '../../shared/ui/Money'
import { describeSavings } from './savingsText'

/** What was paid, line by line. Unset tax and shipping are shown as not entered. */
export function PurchaseSummary({
  purchase,
  referenceCents,
}: {
  purchase: Purchase
  /** The product's current reference price, for the saving line. */
  referenceCents: Cents | null
}) {
  const rows: [string, number | null][] = [
    ['Price paid', purchase.paidCents],
    ['Tax', purchase.taxCents],
    ['Shipping', purchase.shippingCents],
  ]
  return (
    <div className="max-w-prose text-sm">
      <p className="text-muted">
        {purchase.purchasedOn
          ? `Bought ${formatDate(purchase.purchasedOn)}`
          : 'Purchase date not recorded'}
        {purchase.retailer ? ` at ${purchase.retailer}` : ''}
      </p>
      <dl className="mt-2 grid grid-cols-[1fr_auto] gap-x-6 gap-y-1">
        {rows.map(([label, cents]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right text-ink">
              {cents === null ? (
                <span className="text-muted">
                  {label === 'Price paid' ? 'Not recorded' : 'Not entered'}
                </span>
              ) : (
                <Money cents={cents} />
              )}
            </dd>
          </div>
        ))}
        <div className="contents font-medium">
          <dt className="mt-1 border-t border-line pt-1 text-ink">
            Total paid
          </dt>
          <dd className="mt-1 border-t border-line pt-1 text-right text-ink">
            <TotalPaid purchase={purchase} />
          </dd>
        </div>
      </dl>
      <p className="mt-2 text-muted">
        {describeSavings(referenceCents, purchase.paidCents)}
      </p>
      {purchase.returnDeadline ? (
        <p className="mt-2 text-muted">
          Return by {formatDate(purchase.returnDeadline)}
        </p>
      ) : null}
      {purchase.note ? (
        <p className="mt-2 text-muted">{purchase.note}</p>
      ) : null}
    </div>
  )
}

/** The total paid, or "Not recorded" when the price paid is unknown. */
export function TotalPaid({ purchase }: { purchase: Purchase }) {
  const total = purchaseTotalCents(purchase)
  return total === null ? (
    <span className="text-muted">Not recorded</span>
  ) : (
    <Money cents={total} />
  )
}
