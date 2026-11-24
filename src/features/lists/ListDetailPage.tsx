import { Plus } from 'lucide-react'
import { useState } from 'react'
import { useNavigate, useParams } from 'react-router'
import { useData } from '../../data/DataProvider'
import { deleteList, updateList } from '../../data/mutations'
import { budgetForList, type Product } from '../../domain'
import { useToday } from '../../shared/hooks/useToday'
import { BackLink } from '../../shared/ui/BackLink'
import { Button, LinkButton } from '../../shared/ui/Button'
import { ConfirmButton } from '../../shared/ui/ConfirmButton'
import { EmptyState } from '../../shared/ui/EmptyState'
import { Money } from '../../shared/ui/Money'
import { PageHeader } from '../../shared/ui/PageHeader'
import { CheckAllBar } from '../products/CheckAllBar'
import { ProductCard } from '../products/ProductCard'
import { useAutoImages } from '../products/useAutoImages'
import { SpentAndSaved } from '../purchases/SpendingSummary'
import { ListForm } from './ListForm'

export function ListDetailPage() {
  const { listId = '' } = useParams()
  const { data, commit } = useData()
  const today = useToday()
  const navigate = useNavigate()
  const [renaming, setRenaming] = useState(false)
  const [deleteError, setDeleteError] = useState<string | null>(null)
  const listProducts = data.products.filter((p) => p.listId === listId)
  useAutoImages(listProducts)

  const list = data.lists.find((l) => l.id === listId)
  if (!list) {
    return (
      <>
        <BackLink to="/lists">All lists</BackLink>
        <EmptyState title="We can't find that list">
          It may have been deleted. Head back to your lists to pick another.
        </EmptyState>
      </>
    )
  }

  const products = data.products.filter((p) => p.listId === list.id)
  const summary = budgetForList(data, list.id)
  const byStatus = (status: Product['status']) =>
    products.filter((p) => p.status === status)
  const sections: { title: string; items: Product[] }[] = [
    { title: 'Still to buy', items: byStatus('wanted') },
    { title: 'Bought', items: byStatus('purchased') },
    { title: 'Skipped', items: byStatus('skipped') },
  ]

  return (
    <>
      <BackLink to="/lists">All lists</BackLink>
      {renaming ? (
        <ListForm
          initialName={list.name}
          initialOccasion={list.occasion ?? ''}
          submitLabel="Save changes"
          onCancel={() => setRenaming(false)}
          onSubmit={async (input) => {
            const result = await commit(updateList(list.id, input))
            if (!result.ok) return result.error
            setRenaming(false)
            return null
          }}
        />
      ) : (
        <PageHeader
          title={list.name}
          description={list.occasion}
          action={
            <LinkButton to={`/lists/${list.id}/products/new`}>
              <Plus aria-hidden="true" size={18} />
              Add an item
            </LinkButton>
          }
        />
      )}

      <section aria-labelledby="list-spent-heading" className="mb-8">
        <h2
          id="list-spent-heading"
          className="mb-3 font-serif text-lg text-ink"
        >
          Spent and saved in this list
        </h2>
        <SpentAndSaved summary={summary} compact />
      </section>

      {products.length > 0 ? (
        <p className="mb-8 max-w-prose text-ink">
          <Money cents={summary.toGo.toGoCents} /> to go
          {summary.toGo.noReferenceCount > 0
            ? `, not counting ${summary.toGo.noReferenceCount} without a reference price`
            : ''}
          . Planned savings against reference prices:{' '}
          <Money cents={summary.toGo.plannedSavingsCents} />.
        </p>
      ) : null}

      <CheckAllBar products={products} />

      {products.length === 0 ? (
        <EmptyState title="Nothing here yet">
          Add the first thing you&apos;re eyeing. You can set a target price now
          and record prices as you see them.
        </EmptyState>
      ) : (
        sections
          .filter((s) => s.items.length > 0)
          .map((section) => (
            <section key={section.title} className="mb-10">
              <h2 className="mb-3 font-serif text-xl text-ink">
                {section.title}
              </h2>
              <ul className="grid grid-cols-1 gap-3 lg:grid-cols-2">
                {section.items.map((product) => (
                  <ProductCard
                    key={product.id}
                    product={product}
                    purchase={data.purchases.find(
                      (p) => p.productId === product.id,
                    )}
                    observations={data.observations}
                    checks={data.priceChecks}
                    settings={data.settings}
                    today={today}
                  />
                ))}
              </ul>
            </section>
          ))
      )}

      {!renaming ? (
        <div className="mt-12 flex flex-wrap gap-3 border-t border-line pt-6">
          <Button variant="secondary" onClick={() => setRenaming(true)}>
            Rename list
          </Button>
          {products.some((p) => p.status === 'purchased') ? (
            <Button
              variant="danger"
              onClick={() =>
                void commit(deleteList(list.id)).then((r) =>
                  setDeleteError(r.ok ? null : r.error),
                )
              }
            >
              Delete list
            </Button>
          ) : (
            <ConfirmButton
              label="Delete list"
              question={`Delete "${list.name}" and its ${products.length} ${products.length === 1 ? 'item' : 'items'}?`}
              confirmLabel="Delete list"
              onConfirm={() => {
                void commit(deleteList(list.id)).then((r) => {
                  if (r.ok) void navigate('/lists')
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
      ) : null}
    </>
  )
}
