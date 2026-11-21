import { Plus } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate } from 'react-router'
import { useData } from '../../data/DataProvider'
import { addList } from '../../data/mutations'
import { summarizeBudget } from '../../domain'
import { Button } from '../../shared/ui/Button'
import { EmptyState } from '../../shared/ui/EmptyState'
import { Money } from '../../shared/ui/Money'
import { PageHeader } from '../../shared/ui/PageHeader'
import { ListForm } from './ListForm'

export function ListsPage() {
  const { data, commit } = useData()
  const navigate = useNavigate()
  const [creating, setCreating] = useState(false)

  return (
    <>
      <PageHeader
        title="Lists"
        description="One list per person or occasion."
        action={
          creating ? null : (
            <Button onClick={() => setCreating(true)}>
              <Plus aria-hidden="true" size={18} />
              New list
            </Button>
          )
        }
      />

      {creating ? (
        <ListForm
          submitLabel="Create list"
          onCancel={() => setCreating(false)}
          onSubmit={async (input) => {
            const result = await commit(addList(input))
            if (!result.ok) return result.error
            void navigate(`/lists/${result.value.id}`)
            return null
          }}
        />
      ) : null}

      {data.lists.length === 0 ? (
        <EmptyState title="No lists yet">
          Start a list for a person, an occasion, or just something you want.
        </EmptyState>
      ) : (
        <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
          {data.lists.map((list) => {
            const products = data.products.filter((p) => p.listId === list.id)
            const ids = new Set(products.map((p) => p.id))
            const summary = summarizeBudget({
              products,
              purchases: data.purchases.filter((p) => ids.has(p.productId)),
              settings: data.settings,
            })
            const toBuy = products.filter((p) => p.status === 'wanted').length
            return (
              <li key={list.id}>
                <Link
                  to={`/lists/${list.id}`}
                  className="block h-full rounded-card border border-line bg-surface p-5 transition-colors hover:border-line-strong"
                >
                  <h2 className="font-serif text-xl text-ink">{list.name}</h2>
                  {list.occasion ? (
                    <p className="text-sm text-muted">{list.occasion}</p>
                  ) : null}
                  <p className="mt-3 text-sm text-ink">
                    {toBuy} to buy, {summary.purchaseCount} bought
                  </p>
                  {toBuy > 0 ? (
                    <p className="text-sm text-muted">
                      <Money cents={summary.remainingAtTarget.cents} /> still to
                      spend at your targets
                    </p>
                  ) : null}
                </Link>
              </li>
            )
          })}
        </ul>
      )}
    </>
  )
}
