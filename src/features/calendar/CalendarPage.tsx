import { EmptyState } from '../../shared/ui/EmptyState'
import { PageHeader } from '../../shared/ui/PageHeader'

export function CalendarPage() {
  return (
    <>
      <PageHeader title="Calendar" />
      <EmptyState title="Nothing scheduled">
        Your price checks and shopping tasks will show up here.
      </EmptyState>
    </>
  )
}
