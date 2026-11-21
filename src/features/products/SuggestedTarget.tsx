import { useId, useState } from 'react'
import { suggestTarget, type PriceObservation } from '../../domain'
import { formatMoney, type Cents } from '../../domain/money'
import { Button } from '../../shared/ui/Button'

/**
 * A starting point for the buy target. It never applies itself: "Use this" is
 * the only thing that changes a target, and when a target is already set the
 * suggestion appears only after the person presses "Suggest a target".
 */
export function SuggestedTarget({
  productId,
  referenceCents,
  observations,
  discountPercent,
  targetIsSet,
  onUse,
}: {
  productId: string
  referenceCents: Cents | null
  observations: readonly PriceObservation[]
  discountPercent: number
  /** True when a buy target already exists; the suggestion then waits to be asked for. */
  targetIsSet: boolean
  onUse: (cents: Cents) => void
}) {
  const [asked, setAsked] = useState(false)
  const headingId = useId()

  if (targetIsSet && !asked) {
    return (
      <Button variant="secondary" onClick={() => setAsked(true)}>
        Suggest a target
      </Button>
    )
  }

  const suggestion = suggestTarget(
    { id: productId, referenceCents },
    observations,
    discountPercent,
  )
  const suggested = suggestion.cents

  return (
    <section
      aria-labelledby={headingId}
      className="rounded-control border border-line bg-surface p-4"
    >
      <h3 id={headingId} className="text-sm font-medium text-ink">
        Suggested target
        <span className="ml-2 text-xs font-normal text-muted">Suggestion</span>
      </h3>
      {suggested === null ? (
        <p className="mt-1 text-sm text-muted">{suggestion.reason}</p>
      ) : (
        <>
          <p className="mt-1 font-serif text-xl text-ink">
            <span className="money">{formatMoney(suggested)}</span>
          </p>
          <p className="mt-1 text-sm text-muted">{suggestion.reason}</p>
          <p className="mt-1 text-xs text-muted">
            A starting point only. It is not a prediction of any sale.
          </p>
        </>
      )}
      <div className="mt-3 flex flex-wrap gap-3">
        {suggested !== null ? (
          <Button
            onClick={() => {
              onUse(suggested)
              setAsked(false)
            }}
          >
            Use this
          </Button>
        ) : null}
        {asked ? (
          <Button variant="secondary" onClick={() => setAsked(false)}>
            Dismiss
          </Button>
        ) : null}
      </div>
    </section>
  )
}
