import { EmptyState } from '../../shared/ui/EmptyState'
import { PageHeader } from '../../shared/ui/PageHeader'

export function PurchasesPage() {
  return (
    <>
      <PageHeader title="Purchases" />
      <EmptyState title="No purchases yet">
        When you buy something, record it here to keep track of what you spent.
      </EmptyState>
    </>
  )
}
