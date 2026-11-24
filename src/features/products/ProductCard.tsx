import { Link } from 'react-router'
import {
  latestObservation,
  recommend,
  type PriceCheck,
  type PriceObservation,
  type Product,
  type Purchase,
  type Settings,
} from '../../domain'
import { formatDate } from '../../domain/dates'
import { Money } from '../../shared/ui/Money'
import { describePurchasedSaving } from '../purchases/savingsText'
import { ProductImage } from './ProductImage'
import { ProductLink } from './RetailerLink'
import { StatusChip, type ChipKind } from './StatusChip'

export function chipKindFor(
  product: Product,
  observations: readonly PriceObservation[],
  settings: Settings,
  today: string,
  checks: readonly PriceCheck[] = [],
): ChipKind {
  if (product.status === 'purchased') return 'PURCHASED'
  if (product.status === 'skipped') return 'SKIPPED'
  return (
    recommend(product, observations, settings, today, checks)?.status ??
    'UNKNOWN'
  )
}

/** One line of "Chestnut, Women's 7, Nordstrom": the variant and where to buy. */
export function productMeta(product: Product): string {
  return [product.color, product.size, product.retailer]
    .filter((part): part is string => Boolean(part))
    .join(', ')
}

export function ProductCard({
  product,
  purchase,
  observations,
  checks = [],
  settings,
  today,
}: {
  product: Product
  /** The purchase record, for a purchased item: its card shows what was paid. */
  purchase?: Purchase
  observations: readonly PriceObservation[]
  /** The automatic check log, so a failed check marks the price as stale. */
  checks?: readonly PriceCheck[]
  settings: Settings
  /** Local `YYYY-MM-DD`, from `useToday`. */
  today: string
}) {
  const meta = productMeta(product)
  if (product.status === 'purchased' && purchase) {
    return <PurchasedCard product={product} purchase={purchase} meta={meta} />
  }
  const latest = latestObservation(product.id, observations)
  return (
    <li className="min-w-0 rounded-card border border-line bg-surface transition-colors hover:border-line-strong">
      <Link
        to={`/lists/${product.listId}/products/${product.id}`}
        className="flex gap-4 rounded-card p-4"
      >
        <ProductImage name={product.name} imageUrl={product.imageUrl} />
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-lg text-ink">{product.name}</h3>
          {meta ? <p className="text-sm text-muted">{meta}</p> : null}
          <p className="mt-2 flex flex-wrap gap-x-4 gap-y-0.5 text-sm text-ink">
            {product.targetCents !== null ? (
              <span>
                Target <Money cents={product.targetCents} />
              </span>
            ) : null}
            {product.referenceCents !== null ? (
              <span className="text-muted">
                Reference <Money cents={product.referenceCents} />
              </span>
            ) : null}
          </p>
          <p className="mt-0.5 text-sm text-muted">
            {latest ? (
              <>
                {latest.source === 'auto' ? 'Auto-checked' : 'Seen'}{' '}
                <Money cents={latest.observedCents} /> on{' '}
                {formatDate(latest.observedOn)}
              </>
            ) : (
              'No price seen yet'
            )}
          </p>
          <div className="mt-3">
            <StatusChip
              kind={chipKindFor(product, observations, settings, today, checks)}
            />
          </div>
        </div>
      </Link>
      {/* A sibling of the card link, not inside it: links cannot nest. */}
      <div className="border-t border-line px-4">
        <ProductLink product={product} />
      </div>
    </li>
  )
}

/**
 * A bought item: what you paid and what that saved, never a target, a seen
 * price or a recommendation. Set apart by a dashed border and the Purchased
 * label with its icon, not by color alone.
 */
function PurchasedCard({
  product,
  purchase,
  meta,
}: {
  product: Product
  purchase: Purchase
  meta: string
}) {
  const saving = describePurchasedSaving(
    product.referenceCents,
    purchase.paidCents,
  )
  return (
    <li className="min-w-0 rounded-card border border-dashed border-line-strong bg-paper transition-colors hover:border-ink">
      <Link
        to={`/lists/${product.listId}/products/${product.id}`}
        className="flex gap-4 rounded-card p-4"
      >
        <ProductImage name={product.name} imageUrl={product.imageUrl} />
        <div className="min-w-0 flex-1">
          <h3 className="font-serif text-lg text-ink">{product.name}</h3>
          {meta ? <p className="text-sm text-muted">{meta}</p> : null}
          <p className="mt-2 text-sm text-ink">
            {purchase.paidCents === null ? (
              'Price paid not recorded'
            ) : (
              <>
                Paid <Money cents={purchase.paidCents} />
              </>
            )}
          </p>
          {saving ? <p className="text-sm text-muted">{saving}</p> : null}
          {purchase.purchasedOn ? (
            <p className="text-sm text-muted">
              Bought {formatDate(purchase.purchasedOn)}
            </p>
          ) : null}
          <div className="mt-3">
            <StatusChip kind="PURCHASED" />
          </div>
        </div>
      </Link>
      <div className="border-t border-line px-4">
        <ProductLink product={product} />
      </div>
    </li>
  )
}
