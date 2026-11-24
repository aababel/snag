import { useRef, useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useData } from '../../data/DataProvider'
import {
  deleteProduct,
  setAvailability,
  setProductStatus,
  setTarget,
} from '../../data/mutations'
import {
  AVAILABILITY,
  confidenceLabel,
  historyFor,
  recommend,
  type Availability,
} from '../../domain'
import { formatDate } from '../../domain/dates'
import { useToday } from '../../shared/hooks/useToday'
import { BackLink } from '../../shared/ui/BackLink'
import { Button, LinkButton } from '../../shared/ui/Button'
import { ConfirmButton } from '../../shared/ui/ConfirmButton'
import { EmptyState } from '../../shared/ui/EmptyState'
import { SelectField } from '../../shared/ui/Field'
import { Money } from '../../shared/ui/Money'
import { PurchaseSection } from '../purchases/PurchaseSection'
import { ObservationForm } from './ObservationForm'
import { PriceCheckPanel } from './PriceCheckPanel'
import { PriceChart } from './PriceChart'
import { ProductImage } from './ProductImage'
import { useAutoImages } from './useAutoImages'
import { ProductLink } from './RetailerLink'
import { SuggestedTarget } from './SuggestedTarget'
import { StatusChip } from './StatusChip'
import { chipKindFor, productMeta } from './ProductCard'

const AVAILABILITY_LABELS: Record<Availability, string> = {
  'in-stock': 'In stock',
  'out-of-stock': 'Out of stock',
  unknown: 'Not sure',
}

export function ProductDetailPage() {
  const { listId = '', productId = '' } = useParams()
  const { data, commit } = useData()
  const navigate = useNavigate()
  const today = useToday()
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const manualFormRef = useRef<HTMLElement>(null)
  const shown = data.products.find(
    (p) => p.id === productId && p.listId === listId,
  )
  useAutoImages(shown ? [shown] : [])

  const product = data.products.find(
    (p) => p.id === productId && p.listId === listId,
  )
  if (!product) {
    return (
      <>
        <BackLink to={`/lists/${listId}`}>Back to list</BackLink>
        <EmptyState title="We can't find that item">
          It may have been deleted. Head back to the list to pick another.
        </EmptyState>
      </>
    )
  }

  const list = data.lists.find((l) => l.id === product.listId)
  const history = historyFor(product.id, data.observations)
  const verdict = recommend(
    product,
    data.observations,
    data.settings,
    today,
    data.priceChecks,
  )
  const meta = productMeta(product)
  const canObserve = product.status === 'wanted'

  return (
    <>
      <BackLink to={`/lists/${listId}`}>
        {list?.name ?? 'Back to list'}
      </BackLink>

      <header className="mb-8 flex gap-4">
        <ProductImage
          name={product.name}
          imageUrl={product.imageUrl}
          size="lg"
        />
        <div className="min-w-0">
          <h1 className="font-serif text-2xl text-ink">{product.name}</h1>
          {meta ? <p className="mt-1 text-muted">{meta}</p> : null}
          <div className="mt-1">
            <ProductLink product={product} />
          </div>
          <div className="mt-2">
            <StatusChip
              kind={chipKindFor(
                product,
                data.observations,
                data.settings,
                today,
                data.priceChecks,
              )}
            />
          </div>
        </div>
      </header>

      {verdict ? (
        <p className="mb-8 max-w-prose text-ink">{verdict.reason}</p>
      ) : null}

      <section aria-labelledby="prices-heading" className="mb-10">
        <h2 id="prices-heading" className="mb-3 font-serif text-xl text-ink">
          Prices
        </h2>
        <dl className="mb-6 grid max-w-prose grid-cols-2 gap-x-6 gap-y-3 text-sm sm:grid-cols-3">
          <PriceFact label="Reference" cents={product.referenceCents} />
          <PriceFact label="Buy target" cents={product.targetCents} />
          <PriceFact
            label="Consider up to"
            cents={verdict?.considerCents ?? null}
          />
        </dl>

        {canObserve ? (
          <div className="mb-6 max-w-prose">
            <SuggestedTarget
              productId={product.id}
              referenceCents={product.referenceCents}
              observations={data.observations}
              discountPercent={data.settings.suggestionDiscountPercent}
              targetIsSet={product.targetCents !== null}
              onUse={(cents) => void commit(setTarget(product.id, cents))}
            />
          </div>
        ) : null}

        {history.length > 0 ? (
          <PriceChart history={history} targetCents={product.targetCents} />
        ) : null}

        {history.length > 0 ? (
          <table className="mt-4 w-full max-w-prose text-sm">
            <caption className="sr-only">
              Prices you have seen, newest first
            </caption>
            <thead>
              <tr className="text-left text-muted">
                <th scope="col" className="py-2 pr-4 font-medium">
                  Date
                </th>
                <th scope="col" className="py-2 pr-4 font-medium">
                  Price
                </th>
                <th scope="col" className="py-2 font-medium">
                  Where
                </th>
              </tr>
            </thead>
            <tbody>
              {[...history].reverse().map((o) => (
                <tr key={o.id} className="border-t border-line">
                  <td className="py-2 pr-4">{formatDate(o.observedOn)}</td>
                  <td className="py-2 pr-4">
                    <Money cents={o.observedCents} />
                    <span className="block text-xs text-muted">
                      {confidenceLabel(o)}
                      {o.pageAvailability === 'out-of-stock'
                        ? '; page says out of stock'
                        : ''}
                    </span>
                  </td>
                  <td className="py-2 text-muted [overflow-wrap:anywhere]">
                    {[o.retailer, o.note].filter(Boolean).join(', ') || '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        ) : (
          <p className="mt-3 max-w-prose text-muted">
            {canObserve
              ? 'Nothing recorded yet. When you see a price, add it below and Snag will tell you what to do.'
              : 'No prices were recorded for this item.'}
          </p>
        )}
      </section>

      {canObserve ? (
        <PriceCheckPanel
          product={product}
          checks={data.priceChecks}
          onEnterManually={() => {
            const input = manualFormRef.current?.querySelector('input')
            input?.scrollIntoView({ block: 'center' })
            input?.focus()
          }}
        />
      ) : null}

      {canObserve ? (
        <section
          ref={manualFormRef}
          aria-labelledby="add-price-heading"
          className="mb-10"
        >
          <h2
            id="add-price-heading"
            className="mb-3 font-serif text-xl text-ink"
          >
            Record a price
          </h2>
          <ObservationForm productId={product.id} />
        </section>
      ) : null}

      <PurchaseSection product={product} />

      <section aria-labelledby="stock-heading" className="mb-10 max-w-prose">
        <h2 id="stock-heading" className="mb-3 font-serif text-xl text-ink">
          Availability
        </h2>
        <SelectField
          label="Is it in stock?"
          value={product.availability}
          onChange={(value) =>
            void commit(setAvailability(product.id, value as Availability))
          }
          options={AVAILABILITY.map((a) => ({
            value: a,
            label: AVAILABILITY_LABELS[a],
          }))}
        />
        {product.notes ? (
          <p className="mt-4 text-muted">{product.notes}</p>
        ) : null}
      </section>

      <div className="flex flex-wrap gap-3 border-t border-line pt-6">
        <LinkButton
          variant="secondary"
          to={`/lists/${product.listId}/products/${product.id}/edit`}
        >
          Edit item
        </LinkButton>
        {product.status === 'wanted' ? (
          <Button
            variant="secondary"
            onClick={() => void commit(setProductStatus(product.id, 'skipped'))}
          >
            Skip this item
          </Button>
        ) : null}
        {product.status === 'skipped' ? (
          <Button
            variant="secondary"
            onClick={() => void commit(setProductStatus(product.id, 'wanted'))}
          >
            Put back on the list
          </Button>
        ) : null}
        {product.status === 'purchased' ? (
          <Button
            variant="danger"
            onClick={() =>
              void commit(deleteProduct(product.id)).then((r) =>
                setDeleteError(r.ok ? null : r.error),
              )
            }
          >
            Delete item
          </Button>
        ) : (
          <ConfirmButton
            label="Delete item"
            question={`Delete "${product.name}" and its price history?`}
            confirmLabel="Delete item"
            onConfirm={() => {
              void commit(deleteProduct(product.id)).then((r) => {
                if (r.ok) void navigate(`/lists/${product.listId}`)
                else setDeleteError(r.error)
              })
            }}
          />
        )}
        {deleteError ? (
          <p role="alert" className="w-full text-sm text-wait-fg">
            {deleteError}
          </p>
        ) : null}
      </div>
    </>
  )
}

function PriceFact({ label, cents }: { label: string; cents: number | null }) {
  return (
    <div>
      <dt className="text-muted">{label}</dt>
      <dd className="text-ink">
        {cents === null ? (
          <span className="text-muted">Not set</span>
        ) : (
          <Money cents={cents} />
        )}
      </dd>
    </div>
  )
}
