import {
  latestObservation,
  recommend,
  type Product,
  type SnagData,
} from '../../domain'
import { daysBetween, formatDate } from '../../domain/dates'

export type AttentionKind =
  'buy-now' | 'return-soon' | 'needs-target' | 'needs-price'

export interface AttentionItem {
  key: string
  kind: AttentionKind
  productId: string
  listId: string
  productName: string
  message: string
}

/** Return windows closing within this many days are worth surfacing. */
export const RETURN_WARNING_DAYS = 14

const ORDER: Record<AttentionKind, number> = {
  'buy-now': 0,
  'return-soon': 1,
  'needs-target': 2,
  'needs-price': 3,
}

function describeDays(days: number): string {
  if (days === 0) return 'today'
  return days === 1 ? 'in 1 day' : `in ${days} days`
}

/**
 * What deserves a shopping decision, most useful first: things to buy now,
 * then items that cannot be judged yet and what they lack. Return windows are
 * purchase information and live on the Purchases tab (`returnsClosingSoon`).
 */
export function attentionItems(data: SnagData, today: string): AttentionItem[] {
  const items: AttentionItem[] = []
  const base = (p: Product) => ({
    productId: p.id,
    listId: p.listId,
    productName: p.name,
  })

  for (const product of data.products) {
    if (product.status !== 'wanted') continue
    const verdict = recommend(
      product,
      data.observations,
      data.settings,
      today,
      data.priceChecks,
    )
    if (!verdict) continue
    if (verdict.status === 'BUY_NOW') {
      items.push({
        ...base(product),
        key: `buy-${product.id}`,
        kind: 'buy-now',
        message: verdict.reason,
      })
    } else if (verdict.status === 'UNKNOWN') {
      const hasPrice = latestObservation(product.id, data.observations) !== null
      items.push({
        ...base(product),
        key: `unknown-${product.id}`,
        kind: hasPrice ? 'needs-target' : 'needs-price',
        message: hasPrice
          ? 'Set a buy target so Snag can judge the price you saw.'
          : 'No price recorded yet. Add one you have seen.',
      })
    }
  }

  return items
    .map((item, index) => ({ item, index }))
    .sort(
      (a, b) => ORDER[a.item.kind] - ORDER[b.item.kind] || a.index - b.index,
    )
    .map(({ item }) => item)
}

/**
 * Purchases whose return window closes within `RETURN_WARNING_DAYS`, soonest
 * first. Shown at the top of the Purchases tab.
 */
export function returnsClosingSoon(
  data: SnagData,
  today: string,
): AttentionItem[] {
  const items: { days: number; item: AttentionItem }[] = []
  for (const purchase of data.purchases) {
    if (purchase.returnDeadline === null) continue
    const days = daysBetween(today, purchase.returnDeadline)
    if (days < 0 || days > RETURN_WARNING_DAYS) continue
    const product = data.products.find((p) => p.id === purchase.productId)
    if (!product) continue
    items.push({
      days,
      item: {
        productId: product.id,
        listId: product.listId,
        productName: product.name,
        key: `return-${purchase.id}`,
        kind: 'return-soon',
        message: `Return window closes ${formatDate(purchase.returnDeadline)} (${describeDays(days)}).`,
      },
    })
  }
  return items.sort((a, b) => a.days - b.days).map(({ item }) => item)
}
