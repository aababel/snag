import { Loader2, RefreshCw } from 'lucide-react'
import { checkState, type PriceCheck, type Product } from '../../domain'
import { Button, LinkButton } from '../../shared/ui/Button'
import { failureAdvice } from './priceCheck'
import { usePriceChecks } from './usePriceChecks'

const when = new Intl.DateTimeFormat(undefined, {
  dateStyle: 'medium',
  timeStyle: 'short',
})

function LastChecked({ at }: { at: string }) {
  return (
    <p className="text-sm text-muted">
      Last checked <time dateTime={at}>{when.format(new Date(at))}</time>
    </p>
  )
}

/**
 * "Check price" for one item: reads the store's page once, records what it
 * shows, and says plainly what happened. A failure explains itself and offers
 * the manual form in one tap. Nothing here claims the price is live, verified,
 * or for the owner's size or color.
 */
export function PriceCheckPanel({
  product,
  checks,
  onEnterManually,
}: {
  product: Product
  checks: readonly PriceCheck[]
  /** Moves the cursor to the manual price form. */
  onEnterManually: () => void
}) {
  const { snapshot, checkOne } = usePriceChecks()
  const checking = snapshot.running.has(product.id)
  const note = snapshot.notes.get(product.id)
  const state = checkState(product.id, checks)
  // After a reload the session note is gone, but the log still knows.
  const failureText = state.failure
    ? `The last check failed: ${state.failure.reason} The price shown is the last good one.`
    : null
  const failed = note ? note.tone === 'fail' : state.failure !== null

  return (
    <section aria-labelledby="check-heading" className="mb-10 max-w-prose">
      <h2 id="check-heading" className="mb-2 font-serif text-xl text-ink">
        Check the price
      </h2>
      <p className="mb-4 text-sm text-muted">
        Snag reads the store&apos;s page once and records what it shows. A page
        often shows one default size and color, so results say when the variant
        could not be confirmed.
      </p>

      {product.url ? (
        <Button
          onClick={() => void checkOne(product)}
          disabled={checking}
          aria-busy={checking}
        >
          {checking ? (
            <Loader2
              aria-hidden="true"
              size={18}
              className="motion-safe:animate-spin"
            />
          ) : (
            <RefreshCw aria-hidden="true" size={18} />
          )}
          {checking ? 'Checking…' : 'Check price'}
        </Button>
      ) : (
        <div>
          <p className="mb-3 text-sm text-ink">
            Add a link to this item&apos;s page to check its price.
          </p>
          <LinkButton
            variant="secondary"
            to={`/lists/${product.listId}/products/${product.id}/edit`}
          >
            Add a link
          </LinkButton>
        </div>
      )}

      <div role="status" className="mt-3 text-sm">
        {checking ? (
          <p className="text-muted">Reading the store&apos;s page…</p>
        ) : null}
        {!checking && note ? (
          <p className={note.tone === 'ok' ? 'text-buy-fg' : 'text-wait-fg'}>
            {note.text}
          </p>
        ) : null}
        {!checking && !note && failureText ? (
          <p className="text-wait-fg">{failureText}</p>
        ) : null}
      </div>

      {!checking && failed ? (
        <div className="mt-3">
          {state.failure ? (
            <p className="mb-3 text-sm text-muted">
              {failureAdvice(state.failure.kind)}
            </p>
          ) : null}
          <Button variant="secondary" onClick={onEnterManually}>
            Enter the price yourself
          </Button>
        </div>
      ) : null}

      {state.lastCheckedAt ? (
        <div className="mt-3">
          <LastChecked at={state.lastCheckedAt} />
        </div>
      ) : null}
    </section>
  )
}
