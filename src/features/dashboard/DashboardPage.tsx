import { EmptyState } from '../../shared/ui/EmptyState'
import { PageHeader } from '../../shared/ui/PageHeader'

export function DashboardPage() {
  return (
    <>
      <PageHeader title="Home" description="Know when to snag it." />
      <EmptyState title="Nothing to show yet">
        Once you add things you are eyeing, this is where you will see what is
        worth buying now.
      </EmptyState>
    </>
  )
}
