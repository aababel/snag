import type { PriceCheckOutcome } from '../../data/mutations'
import { formatMoney } from '../../domain/money'
import type { Product } from '../../domain/schema'
import type { Result } from '../../shared/storage/result'

/**
 * Runs price checks one at a time per item and, for "Check all", one item at a
 * time with a pause between. It is a small framework-free store so the product
 * page and the list page show the same state, and so a check keeps going (and
 * is still recorded) if the screen that started it is left.
 *
 * - A second tap on an item already being checked does nothing.
 * - "Check all" never runs twice at once, and goes strictly one after another
 *   with a pause, so a list never becomes a burst of requests to a store.
 * - It stops early when the endpoint says "too many checks" or is missing:
 *   carrying on would only fail the same way.
 */

export const BULK_PAUSE_MS = 2000

export interface CheckNote {
  tone: 'ok' | 'fail'
  text: string
}

export interface RunnerSnapshot {
  /** Items with a check in flight. */
  running: ReadonlySet<string>
  /** Progress of "Check all", or `null` when none is running. */
  bulk: { done: number; total: number } | null
  /** What the last check of each item said, for this session. */
  notes: ReadonlyMap<string, CheckNote>
  /** One line about the last "Check all", or `null`. */
  bulkSummary: string | null
}

export type Recorder = (
  productId: string,
  link: string,
  outcome: PriceCheckOutcome,
) => Promise<Result<unknown, string>>

export interface RunnerDeps {
  request: (link: string) => Promise<PriceCheckOutcome>
  sleep: (ms: number) => Promise<void>
  pauseMs?: number
}

type Checkable = Pick<Product, 'id' | 'url' | 'status'>

function describe(outcome: PriceCheckOutcome): CheckNote {
  if (!outcome.ok) return { tone: 'fail', text: outcome.reason }
  const price = formatMoney(outcome.priceCents)
  return {
    tone: 'ok',
    text:
      outcome.variant === 'matched'
        ? `Found ${price}. The page's data matched your linked variant.`
        : `Found ${price}. Auto-checked, variant not confirmed: it may be the price for a different size or color.`,
  }
}

export interface PriceCheckRunner {
  getSnapshot(): RunnerSnapshot
  subscribe(listener: () => void): () => void
  checkOne(
    product: Checkable,
    record: Recorder,
  ): Promise<PriceCheckOutcome | null>
  checkAll(products: readonly Checkable[], record: Recorder): Promise<void>
  /** Forgets everything (used by tests). */
  reset(): void
}

export function createPriceCheckRunner(deps: RunnerDeps): PriceCheckRunner {
  const pause = deps.pauseMs ?? BULK_PAUSE_MS
  const listeners = new Set<() => void>()
  let snapshot: RunnerSnapshot = emptySnapshot()
  let bulkActive = false

  function emptySnapshot(): RunnerSnapshot {
    return {
      running: new Set(),
      bulk: null,
      notes: new Map(),
      bulkSummary: null,
    }
  }

  function update(change: Partial<RunnerSnapshot>) {
    snapshot = { ...snapshot, ...change }
    for (const listener of listeners) listener()
  }

  async function checkOne(product: Checkable, record: Recorder) {
    const link = product.url
    // The guard is synchronous (before any await), so two taps in the same
    // moment cannot both get through.
    if (!link || product.status !== 'wanted') return null
    if (snapshot.running.has(product.id)) return null
    update({ running: new Set(snapshot.running).add(product.id) })

    let outcome: PriceCheckOutcome | null = null
    let note: CheckNote
    try {
      outcome = await deps.request(link)
      const saved = await record(product.id, link, outcome)
      note = saved.ok ? describe(outcome) : { tone: 'fail', text: saved.error }
    } catch {
      note = {
        tone: 'fail',
        text: 'Something went wrong while saving the result.',
      }
    } finally {
      const running = new Set(snapshot.running)
      running.delete(product.id)
      update({ running })
    }
    update({ notes: new Map(snapshot.notes).set(product.id, note) })
    return outcome
  }

  async function checkAll(products: readonly Checkable[], record: Recorder) {
    if (bulkActive) return
    const queue = products.filter(
      (p) =>
        p.status === 'wanted' && Boolean(p.url) && !snapshot.running.has(p.id),
    )
    if (queue.length === 0) return
    bulkActive = true
    let found = 0
    let failed = 0
    let stoppedBecause: string | null = null
    update({ bulk: { done: 0, total: queue.length }, bulkSummary: null })
    try {
      for (const [index, product] of queue.entries()) {
        const outcome = await checkOne(product, record)
        // `null`: already being checked elsewhere; not counted either way.
        if (outcome === null) continue
        if (outcome.ok) found += 1
        else failed += 1
        update({ bulk: { done: index + 1, total: queue.length } })
        if (
          !outcome.ok &&
          (outcome.kind === 'rate-limited' || outcome.kind === 'unavailable')
        ) {
          stoppedBecause = outcome.reason
          break
        }
        if (index < queue.length - 1) await deps.sleep(pause)
      }
    } finally {
      bulkActive = false
    }
    const checked = found + failed
    update({
      bulk: null,
      bulkSummary: `Checked ${checked} of ${queue.length}: ${found} ${found === 1 ? 'price' : 'prices'} found, ${failed} could not be read.${stoppedBecause ? ` Stopped early: ${stoppedBecause}` : ''}`,
    })
  }

  return {
    getSnapshot: () => snapshot,
    subscribe(listener) {
      listeners.add(listener)
      return () => listeners.delete(listener)
    },
    checkOne,
    checkAll,
    reset() {
      snapshot = emptySnapshot()
      bulkActive = false
      for (const listener of listeners) listener()
    },
  }
}
