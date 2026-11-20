import { Link } from 'react-router'
import {
  latestObservation,
  recommend,
  type PriceObservation,
  type Product,
  type Settings,
} from '../../domain'
import { formatDate, toIsoDate } from '../../domain/dates'
import { Money } from '../../shared/ui/Money'
import { ProductImage } from './ProductImage'
import { StatusChip, type ChipKind } from './StatusChip'

export function chipKindFor(
  product: Product,
  observations: readonly PriceObservation[],
  settings: Settings,
  today: string,
): ChipKind {
  if (product.status === 'purchased') return 'PURCHASED'
  if (product.status === 'skipped') return 'SKIPPED'
  return recommend(product, observations, settings, today)?.status ?? 'UNKNOWN'
}

/** One line of "Chestnut, Women's 7, Nordstrom": the variant and where to buy. */
export function productMeta(product: Product): string {
  return [product.color, product.size, product.retailer]
    .filter((part): part is string => Boolean(part))
    .join(', ')
}

export function ProductCard({
  product,
  observations,
  settings,
}: {
  product: Product
  observations: readonly PriceObservation[]
  settings: Settings
}) {
  const latest = latestObservation(product.id, observations)
  const meta = productMeta(product)
  return (
    <li>
      <Link
        to={`/lists/${product.listId}/products/${product.id}`}
        className="flex gap-4 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong"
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
                Seen <Money cents={latest.observedCents} /> on{' '}
                {formatDate(latest.observedOn)}
              </>
            ) : (
              'No price seen yet'
            )}
          </p>
          <div className="mt-3">
            <StatusChip
              kind={chipKindFor(
                product,
                observations,
                settings,
                toIsoDate(new Date()),
              )}
            />
          </div>
        </div>
      </Link>
    </li>
  )
}
