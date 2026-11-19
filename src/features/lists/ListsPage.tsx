import { EmptyState } from '../../shared/ui/EmptyState'
import { PageHeader } from '../../shared/ui/PageHeader'

export function ListsPage() {
  return (
    <>
      <PageHeader title="Lists" />
      <EmptyState title="No lists yet">
        Start a list for a person, an occasion, or just something you want.
      </EmptyState>
    </>
  )
}
