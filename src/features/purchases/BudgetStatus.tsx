import { Link } from 'react-router'
import type { BudgetSummary } from '../../domain'
import { Money } from '../../shared/ui/Money'

/**
 * Budget in plain words plus a thin bar. The budget is the user's own number;
 * when it is not set we say so and point to Settings rather than assume one.
 */
export function BudgetStatus({ summary }: { summary: BudgetSummary }) {
  const { budgetCents, spentCents } = summary
  if (budgetCents === null) {
    return (
      <p className="text-muted">
        No budget set.{' '}
        <Link
          to="/settings"
          className="text-accent underline underline-offset-4"
        >
          Set a budget
        </Link>{' '}
        to see how much room you have left.
      </p>
    )
  }

  const over = spentCents > budgetCents
  const percent =
    budgetCents === 0
      ? 100
      : Math.min(100, Math.round((spentCents / budgetCents) * 100))
  const afterPlan = summary.budgetAfterPlanCents

  return (
    <div className="max-w-prose">
      <p className="text-ink">
        <Money cents={spentCents} /> of <Money cents={budgetCents} /> spent.{' '}
        {over ? (
          <strong className="font-medium text-wait-fg">
            Over budget by <Money cents={spentCents - budgetCents} />.
          </strong>
        ) : (
          <>
            <Money cents={budgetCents - spentCents} /> left.
          </>
        )}
      </p>
      <div
        role="meter"
        aria-label="Budget used"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% of your budget spent`}
        className="mt-2 h-2 overflow-hidden rounded-chip bg-line"
      >
        <div
          className={`h-full ${over ? 'bg-wait-fg' : 'bg-accent'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {afterPlan !== null && summary.toGo.toGoCents > 0 ? (
        <p className="mt-2 text-sm text-muted">
          If you buy everything left (at your targets where you set one,
          otherwise at full price),{' '}
          {afterPlan >= 0 ? (
            <>
              you would have <Money cents={afterPlan} /> to spare
            </>
          ) : (
            <>
              you would be <Money cents={-afterPlan} /> over
            </>
          )}
          , before tax and shipping.
        </p>
      ) : null}
      {summary.excludedFromPlanCount > 0 ? (
        <p className="mt-1 text-sm text-muted">
          {summary.excludedFromPlanCount}{' '}
          {summary.excludedFromPlanCount === 1
            ? 'item without a reference price is'
            : 'items without a reference price are'}{' '}
          not counted, so the real total will be higher.
        </p>
      ) : null}
    </div>
  )
}
