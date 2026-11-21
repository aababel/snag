import { Link } from 'react-router'
import { useData } from '../../data/DataProvider'
import { summarizeBudget } from '../../domain'
import { formatDate } from '../../domain/dates'
import { groupTasks } from '../calendar/calendar'
import { TaskList } from '../calendar/TaskList'
import { StatusChip } from '../products/StatusChip'
import { BudgetStatus } from '../purchases/BudgetStatus'
import { useToday } from '../../shared/hooks/useToday'
import { EmptyState } from '../../shared/ui/EmptyState'
import { Money } from '../../shared/ui/Money'
import { PageHeader } from '../../shared/ui/PageHeader'
import { attentionItems, type AttentionKind } from './attention'

const CHIP_FOR: Partial<Record<AttentionKind, 'BUY_NOW' | 'UNKNOWN'>> = {
  'buy-now': 'BUY_NOW',
  'needs-price': 'UNKNOWN',
  'needs-target': 'UNKNOWN',
}

export function DashboardPage() {
  const { data } = useData()
  const today = useToday()
  const summary = summarizeBudget(data)
  const attention = attentionItems(data, today)
  const groups = groupTasks(data.tasks, today)
  const dueNow = [...groups.overdue, ...groups.today]

  if (data.products.length === 0) {
    return (
      <>
        <PageHeader title="Home" description={formatDate(today)} />
        <EmptyState title="Nothing to show yet">
          Start a list and add things you are eyeing. This is where you will see
          what is worth buying now.{' '}
          <Link
            to="/lists"
            className="text-accent underline underline-offset-4"
          >
            Go to your lists
          </Link>
          .
        </EmptyState>
      </>
    )
  }

  return (
    <>
      <PageHeader title="Home" description={formatDate(today)} />

      <section aria-labelledby="stand-heading" className="mb-10">
        <h2 id="stand-heading" className="mb-3 font-serif text-xl text-ink">
          Where you stand
        </h2>
        <p className="max-w-prose text-lg text-ink">
          You have spent <Money cents={summary.spentCents} /> on{' '}
          {summary.purchaseCount}{' '}
          {summary.purchaseCount === 1 ? 'purchase' : 'purchases'}, including
          any tax and shipping you entered.{' '}
          {summary.remainingAtTarget.cents > 0 ? (
            <>
              The rest of your list comes to{' '}
              <Money cents={summary.remainingAtTarget.cents} /> at your targets,
              before tax and shipping.
              {summary.potentialSavingsCents > 0 ? (
                <>
                  {' '}
                  Those targets are{' '}
                  <Money cents={summary.potentialSavingsCents} /> under the
                  reference prices.
                </>
              ) : null}
            </>
          ) : null}
        </p>
        {summary.remainingAtTarget.unpricedCount > 0 ? (
          <p className="mt-1 max-w-prose text-sm text-muted">
            {summary.remainingAtTarget.unpricedCount}{' '}
            {summary.remainingAtTarget.unpricedCount === 1
              ? 'item without a target is'
              : 'items without a target are'}{' '}
            not counted in the targets total.
          </p>
        ) : null}
        {summary.savingsUncomparedCount > 0 ? (
          <p className="mt-1 max-w-prose text-sm text-muted">
            {summary.savingsUncomparedCount}{' '}
            {summary.savingsUncomparedCount === 1
              ? 'item with a target has no reference price, so it is'
              : 'items with a target have no reference price, so they are'}{' '}
            left out of that comparison.
          </p>
        ) : null}
        <div className="mt-5">
          <BudgetStatus summary={summary} />
        </div>
      </section>

      <section aria-labelledby="today-heading" className="mb-10 max-w-prose">
        <h2 id="today-heading" className="mb-3 font-serif text-xl text-ink">
          Today
        </h2>
        {dueNow.length > 0 ? (
          <TaskList tasks={dueNow} showDate />
        ) : (
          <p className="text-muted">
            Nothing due today.{' '}
            <Link
              to="/calendar"
              className="text-accent underline underline-offset-4"
            >
              Plan a price check
            </Link>
            .
          </p>
        )}
      </section>

      <section aria-labelledby="attention-heading" className="mb-10">
        <h2 id="attention-heading" className="mb-3 font-serif text-xl text-ink">
          Needs your attention
        </h2>
        {attention.length === 0 ? (
          <p className="text-muted">
            You are all caught up. Nothing needs a decision right now.
          </p>
        ) : (
          <ul className="grid max-w-prose grid-cols-1 gap-2">
            {attention.map((item) => (
              <li key={item.key}>
                <Link
                  to={`/lists/${item.listId}/products/${item.productId}`}
                  className="flex items-start justify-between gap-4 rounded-card border border-line bg-surface p-4 transition-colors hover:border-line-strong"
                >
                  <span className="min-w-0">
                    <span className="block font-serif text-lg text-ink">
                      {item.productName}
                    </span>
                    <span className="block text-sm text-muted">
                      {item.message}
                    </span>
                  </span>
                  {CHIP_FOR[item.kind] ? (
                    <span className="shrink-0">
                      <StatusChip kind={CHIP_FOR[item.kind] ?? 'UNKNOWN'} />
                    </span>
                  ) : null}
                </Link>
              </li>
            ))}
          </ul>
        )}
      </section>
    </>
  )
}
