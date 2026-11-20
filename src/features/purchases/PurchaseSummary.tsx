import { purchaseTotalCents, type Purchase } from '../../domain'
import { formatDate } from '../../domain/dates'
import { Money } from '../../shared/ui/Money'

/** What was paid, line by line. Unset tax and shipping are shown as not entered. */
export function PurchaseSummary({ purchase }: { purchase: Purchase }) {
  const rows: [string, number | null, boolean][] = [
    ['Item', purchase.itemCents, false],
    ['Discount', purchase.discountCents, true],
    ['Tax', purchase.taxCents, false],
    ['Shipping', purchase.shippingCents, false],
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
        {rows.map(([label, cents, negative]) => (
          <div key={label} className="contents">
            <dt className="text-muted">{label}</dt>
            <dd className="text-right text-ink">
              {cents === null ? (
                <span className="text-muted">Not entered</span>
              ) : (
                <>
                  {negative ? '−' : ''}
                  <Money cents={cents} />
                </>
              )}
            </dd>
          </div>
        ))}
        <div className="contents font-medium">
          <dt className="mt-1 border-t border-line pt-1 text-ink">
            Total paid
          </dt>
          <dd className="mt-1 border-t border-line pt-1 text-right text-ink">
            <Money cents={purchaseTotalCents(purchase)} />
          </dd>
        </div>
      </dl>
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
