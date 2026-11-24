import type { BudgetSummary } from '../../domain'
import { Money } from '../../shared/ui/Money'
import { BudgetStatus } from './BudgetStatus'

function plural(count: number, one: string, many: string): string {
  return count === 1 ? one : many
}

/**
 * "Where you stand", shared by Home and Purchases so the two never disagree:
 * what was spent and saved so far, then what is left to buy as a subtraction
 * that adds up, then the budget (if there is one).
 */
export function WhereYouStand({ summary }: { summary: BudgetSummary }) {
  return (
    <section aria-labelledby="stand-heading" className="mb-10">
      <h2 id="stand-heading" className="mb-4 font-serif text-xl text-ink">
        Where you stand
      </h2>
      <SpentAndSaved summary={summary} />
      <ToGoTable summary={summary} />
      <div className="mt-6">
        <BudgetStatus summary={summary} />
      </div>
    </section>
  )
}

/** Spent and Saved cards, shared by Purchases and a list's own page. */
export function SpentAndSaved({
  summary,
  compact = false,
}: {
  summary: BudgetSummary
  compact?: boolean
}) {
  const { purchaseCount, spentCents, savedCents, savedNotCountedCount } =
    summary
  const over = savedCents < 0
  return (
    <div className="max-w-prose">
      <dl className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="min-w-0 rounded-card border border-line bg-surface p-4">
          <dt className="text-sm text-muted">Spent</dt>
          <dd className="mt-1">
            <span
              className={`block font-serif ${compact ? 'text-xl' : 'text-2xl'} text-ink [overflow-wrap:anywhere]`}
            >
              <Money cents={spentCents} />
            </span>
            <span className="mt-1 block text-xs text-muted">
              {purchaseCount === 0
                ? 'No purchases yet'
                : `${purchaseCount} ${plural(purchaseCount, 'purchase', 'purchases')}, including any tax and shipping you entered`}
            </span>
          </dd>
        </div>
        <div className="min-w-0 rounded-card border border-line bg-surface p-4">
          <dt className="text-sm text-muted">
            {over ? 'Over reference' : 'Saved'}
          </dt>
          <dd className="mt-1">
            <span
              className={`block font-serif ${compact ? 'text-xl' : 'text-2xl'} text-ink [overflow-wrap:anywhere]`}
            >
              <Money cents={over ? -savedCents : savedCents} />
            </span>
            <span className="mt-1 block text-xs text-muted">
              {over
                ? 'You paid more than the reference prices, item prices only'
                : 'Reference price minus price paid, item prices only'}
            </span>
          </dd>
        </div>
      </dl>
      {purchaseCount === 0 ? (
        <p className="mt-3 text-muted">
          Nothing bought yet. When you record a purchase, what you spent and
          saved shows up here.
        </p>
      ) : null}
      {summary.paidUnknownCount > 0 ? (
        <p className="mt-3 text-sm text-muted">
          {summary.paidUnknownCount} purchased{' '}
          {plural(summary.paidUnknownCount, 'item has', 'items have')} no price
          paid recorded, so{' '}
          {plural(summary.paidUnknownCount, 'it is', 'they are')} left out of
          what you spent and saved.
        </p>
      ) : null}
      {savedNotCountedCount > 0 ? (
        <p className="mt-3 text-sm text-muted">
          {savedNotCountedCount} purchased{' '}
          {plural(savedNotCountedCount, 'item has', 'items have')} no reference
          price, so {plural(savedNotCountedCount, 'it was', 'they were')} not
          counted in what you saved.
        </p>
      ) : null}
    </div>
  )
}

function ToGoTable({ summary }: { summary: BudgetSummary }) {
  const { toGo } = summary
  const nothingLeft =
    toGo.fullPriceCents === 0 &&
    toGo.noTargetCount === 0 &&
    toGo.noReferenceCount === 0
  return (
    <div className="mt-8 max-w-prose">
      <h3 id="to-go-heading" className="mb-2 font-serif text-lg text-ink">
        Still to buy
      </h3>
      {nothingLeft ? (
        <p className="text-muted">Nothing left on your list to buy.</p>
      ) : (
        <>
          <table
            aria-labelledby="to-go-heading"
            className="w-full border-collapse text-ink"
          >
            <thead className="sr-only">
              <tr>
                <th scope="col">Line</th>
                <th scope="col">Amount</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <th scope="row" className="py-1.5 pr-4 text-left font-normal">
                  Remaining items at full price
                </th>
                <td className="py-1.5 text-right">
                  <Money cents={toGo.fullPriceCents} />
                </td>
              </tr>
              <tr>
                <th scope="row" className="py-1.5 pr-4 text-left font-normal">
                  <span aria-hidden="true">− </span>
                  <span className="sr-only">Less: </span>
                  Planned savings
                </th>
                <td className="py-1.5 text-right">
                  <Money cents={toGo.plannedSavingsCents} />
                </td>
              </tr>
              <tr className="border-t border-line-strong">
                <th
                  scope="row"
                  className="pt-2 pr-4 text-left font-medium text-ink"
                >
                  <span className="sr-only">Equals: </span>To go
                </th>
                <td className="pt-2 text-right font-serif text-xl">
                  <Money cents={toGo.toGoCents} />
                </td>
              </tr>
            </tbody>
          </table>
          {toGo.noTargetCount > 0 ? (
            <p className="mt-2 text-sm text-muted">
              {toGo.noTargetCount}{' '}
              {plural(toGo.noTargetCount, 'item has', 'items have')} no target,
              counted at full price.
            </p>
          ) : null}
          {toGo.noReferenceCount > 0 ? (
            <p className="mt-1 text-sm text-muted">
              {toGo.noReferenceCount}{' '}
              {plural(toGo.noReferenceCount, 'item has', 'items have')} no
              reference price and {plural(toGo.noReferenceCount, 'is', 'are')}{' '}
              left out.
            </p>
          ) : null}
        </>
      )}
    </div>
  )
}
