import { useCallback, useSyncExternalStore } from 'react'
import { useData } from '../../data/DataProvider'
import { recordPriceCheck } from '../../data/mutations'
import { toIsoDate } from '../../domain/dates'
import { requestPriceCheck } from './priceCheck'
import { createPriceCheckRunner, type Recorder } from './priceCheckRunner'

/** How the runner waits between items; tests replace it to skip the pause. */
export const timing = {
  sleep: (ms: number): Promise<void> =>
    new Promise((resolve) => setTimeout(resolve, ms)),
}

/** The app's one runner, shared by every screen. */
export const priceCheckRunner = createPriceCheckRunner({
  request: (link) => requestPriceCheck(link),
  sleep: (ms) => timing.sleep(ms),
})

export function usePriceChecks() {
  const snapshot = useSyncExternalStore(
    priceCheckRunner.subscribe,
    priceCheckRunner.getSnapshot,
  )
  const { commit } = useData()
  // The date is read when the result arrives, not when the button was tapped.
  const record: Recorder = useCallback(
    (productId, link, outcome) =>
      commit(recordPriceCheck(productId, link, outcome, toIsoDate(new Date()))),
    [commit],
  )
  return {
    snapshot,
    checkOne: useCallback(
      (product: Parameters<typeof priceCheckRunner.checkOne>[0]) =>
        priceCheckRunner.checkOne(product, record),
      [record],
    ),
    checkAll: useCallback(
      (products: Parameters<typeof priceCheckRunner.checkAll>[0]) =>
        priceCheckRunner.checkAll(products, record),
      [record],
    ),
  }
}
