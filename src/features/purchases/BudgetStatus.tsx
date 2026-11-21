import { Link } from 'react-router'
import type { BudgetSummary } from '../../domain'
import { Money } from '../../shared/ui/Money'

/**
 * Budget in plain words plus a thin bar. With no budget of the owner's own,
 * the budget is automatic (the full price of everything on the list). It is
 * labelled as such, with a way to set a real one, so it is never mistaken for
 * a limit the owner chose.
 */
export function BudgetStatus({ summary }: { summary: BudgetSummary }) {
  const { budgetCents, spentCents, budgetIsAutomatic } = summary
  const over = spentCents > budgetCents
  const percent =
    budgetCents === 0
      ? 100
      : Math.min(100, Math.round((spentCents / budgetCents) * 100))
  const afterPlan = summary.budgetAfterPlanCents
  const unpriced = summary.automaticBudgetUnpricedCount

  return (
    <div className="max-w-prose">
      <h3 className="mb-1 text-sm font-medium text-ink">
        {budgetIsAutomatic ? 'Budget (automatic)' : 'Budget'}
      </h3>
      {budgetIsAutomatic ? (
        <>
          <p className="mb-2 text-sm text-muted">
            No budget set, so this uses the full price of everything on your
            list. Want a different limit?{' '}
            <Link
              to="/settings#budget"
              className="text-accent underline underline-offset-4"
            >
              Set your budget
            </Link>
            .
          </p>
          {unpriced > 0 ? (
            <p className="mb-2 text-sm text-muted">
              {unpriced}{' '}
              {unpriced === 1
                ? 'item has no reference price, so it is'
                : 'items have no reference price, so they are'}{' '}
              not part of that total.
            </p>
          ) : null}
        </>
      ) : null}
      <p className="text-ink">
        <Money cents={spentCents} /> of <Money cents={budgetCents} /> spent.{' '}
        {over ? (
          <strong className="font-medium text-wait-fg">
            {budgetIsAutomatic
              ? 'Over the automatic budget by'
              : 'Over budget by'}{' '}
            <Money cents={spentCents - budgetCents} />.
          </strong>
        ) : (
          <>
            <Money cents={budgetCents - spentCents} /> left.
          </>
        )}
      </p>
      <div
        role="meter"
        aria-label={budgetIsAutomatic ? 'Automatic budget used' : 'Budget used'}
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={percent}
        aria-valuetext={`${percent}% of your ${budgetIsAutomatic ? 'automatic ' : ''}budget spent`}
        className="mt-2 h-2 overflow-hidden rounded-chip bg-line"
      >
        <div
          className={`h-full ${over ? 'bg-wait-fg' : 'bg-accent'}`}
          style={{ width: `${percent}%` }}
        />
      </div>
      {summary.toGo.toGoCents > 0 ? (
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
