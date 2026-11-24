import { Loader2, RefreshCw } from 'lucide-react'
import type { Product } from '../../domain'
import { Button } from '../../shared/ui/Button'
import { usePriceChecks } from './usePriceChecks'

/**
 * "Check all" for a list: every item still wanted that has a link, one after
 * another with a short pause (see `priceCheckRunner`). Progress and the result
 * are announced politely; each item's own outcome is on its page.
 */
export function CheckAllBar({ products }: { products: readonly Product[] }) {
  const { snapshot, checkAll } = usePriceChecks()
  const checkable = products.filter((p) => p.status === 'wanted' && p.url)
  if (checkable.length === 0) return null
  const { bulk, bulkSummary } = snapshot
  const busy =
    bulk !== null || checkable.some((p) => snapshot.running.has(p.id))

  return (
    <section aria-label="Check prices" className="mb-8 max-w-prose">
      <Button
        variant="secondary"
        onClick={() => void checkAll(checkable)}
        disabled={busy}
        aria-busy={busy}
      >
        {busy ? (
          <Loader2
            aria-hidden="true"
            size={18}
            className="motion-safe:animate-spin"
          />
        ) : (
          <RefreshCw aria-hidden="true" size={18} />
        )}
        {busy ? 'Checking…' : `Check all ${checkable.length} prices`}
      </Button>
      <div role="status" className="mt-2 text-sm text-muted">
        {bulk
          ? `Checking ${Math.min(bulk.done + 1, bulk.total)} of ${bulk.total}, one at a time.`
          : (bulkSummary ??
            'Reads each store page once, one at a time. Results say when the size or color could not be confirmed.')}
      </div>
    </section>
  )
}
