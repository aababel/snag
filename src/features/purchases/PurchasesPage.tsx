import { Link } from 'react-router'
import { useData } from '../../data/DataProvider'
import { purchaseTotalCents, summarizeBudget } from '../../domain'
import { EmptyState } from '../../shared/ui/EmptyState'
import { Money } from '../../shared/ui/Money'
import { PageHeader } from '../../shared/ui/PageHeader'
import { BudgetStatus } from './BudgetStatus'
import { PurchaseSummary } from './PurchaseSummary'

export function PurchasesPage() {
  const { data } = useData()
  const summary = summarizeBudget(data)
  // Newest first; purchases with no recorded date go last.
  const purchases = [...data.purchases].sort((a, b) =>
    (b.purchasedOn ?? '').localeCompare(a.purchasedOn ?? ''),
  )

  return (
    <>
      <PageHeader title="Purchases" />
      <section aria-labelledby="budget-heading" className="mb-10">
        <h2 id="budget-heading" className="mb-3 font-serif text-xl text-ink">
          Budget
        </h2>
        <BudgetStatus summary={summary} />
      </section>

      {purchases.length === 0 ? (
        <EmptyState title="No purchases yet">
          When you buy something, open it from your list and choose Mark as
          purchased. It will show up here with what you paid.
        </EmptyState>
      ) : (
        <section aria-labelledby="spent-heading">
          <h2 id="spent-heading" className="mb-1 font-serif text-xl text-ink">
            Spent so far: <Money cents={summary.spentCents} />
          </h2>
          <p className="mb-4 text-sm text-muted">
            Includes tax and shipping where you entered them.
          </p>
          <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
            {purchases.map((purchase) => {
              const product = data.products.find(
                (p) => p.id === purchase.productId,
              )
              return (
                <li
                  key={purchase.id}
                  className="rounded-card border border-line bg-surface p-5"
                >
                  <div className="mb-2 flex items-center justify-between gap-4">
                    <h3 className="min-w-0 font-serif text-lg text-ink">
                      {product ? (
                        <Link
                          to={`/lists/${product.listId}/products/${product.id}`}
                          className="inline-flex min-h-touch max-w-full items-center underline-offset-4 hover:underline [overflow-wrap:anywhere]"
                        >
                          {product.name}
                        </Link>
                      ) : (
                        'Removed item'
                      )}
                    </h3>
                    <span className="shrink-0 text-ink">
                      <Money cents={purchaseTotalCents(purchase)} />
                    </span>
                  </div>
                  <PurchaseSummary
                    purchase={purchase}
                    referenceCents={product?.referenceCents ?? null}
                  />
                </li>
              )
            })}
          </ul>
        </section>
      )}
    </>
  )
}
