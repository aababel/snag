import { fixedClock, makeProduct, makePurchase } from '../shared/test/factories'
import { budgetForList, summarizeBudget } from './budget'
import { createSeedData } from './seed'
import { DEFAULT_SETTINGS, type SnagData } from './schema'

const NOW = fixedClock.nowIso()
const list = (id: string) => ({ id, name: id, createdAt: NOW })

/** Two lists with their own purchases, so any leak between them shows up. */
function twoLists(): SnagData {
  return {
    lists: [list('list_a'), list('list_b')],
    products: [
      makeProduct({
        id: 'a1',
        listId: 'list_a',
        status: 'purchased',
        referenceCents: 8800,
      }),
      makeProduct({
        id: 'a2',
        listId: 'list_a',
        status: 'purchased',
        referenceCents: null,
      }),
      makeProduct({
        id: 'a3',
        listId: 'list_a',
        referenceCents: 5000,
        targetCents: 4000,
      }),
      makeProduct({
        id: 'b1',
        listId: 'list_b',
        status: 'purchased',
        referenceCents: 3800,
      }),
      makeProduct({
        id: 'b2',
        listId: 'list_b',
        status: 'purchased',
        referenceCents: 1000,
      }),
    ],
    observations: [],
    priceChecks: [],
    purchases: [
      makePurchase({
        id: 'pa1',
        productId: 'a1',
        paidCents: 6800,
        taxCents: 500,
        shippingCents: 300,
      }),
      makePurchase({ id: 'pa2', productId: 'a2', paidCents: 1200 }),
      makePurchase({ id: 'pb1', productId: 'b1', paidCents: 3400 }),
      makePurchase({ id: 'pb2', productId: 'b2', paidCents: 1500 }),
    ],
    tasks: [],
    settings: { ...DEFAULT_SETTINGS },
  }
}

describe('budgetForList', () => {
  it('counts only that list: spent includes tax and shipping, saved is item prices only', () => {
    const a = budgetForList(twoLists(), 'list_a')
    expect(a.purchaseCount).toBe(2)
    expect(a.spentCents).toBe(6800 + 500 + 300 + 1200)
    expect(a.savedCents).toBe(2000) // a1 only; a2 has no reference price
    expect(a.savedNotCountedCount).toBe(1)
  })

  it('does not leak between lists', () => {
    const data = twoLists()
    const b = budgetForList(data, 'list_b')
    expect(b.purchaseCount).toBe(2)
    expect(b.spentCents).toBe(3400 + 1500)
    expect(b.savedCents).toBe(400 - 500) // net overspend in list_b
    expect(b.savedNotCountedCount).toBe(0)
    // The two lists add up to the app-wide figures, nothing counted twice.
    const whole = budgetForList(data, 'list_a').spentCents + b.spentCents
    expect(whole).toBe(summarizeBudget(data).spentCents)
  })

  it('uses the same figures as the app-wide summary when there is one list', () => {
    const seed = createSeedData(fixedClock)
    const only = seed.lists[0]!
    const forList = budgetForList(seed, only.id)
    expect(forList.spentCents).toBe(10000)
    expect(forList.savedCents).toBe(0)
  })

  it('is $0 and $0 for a list with no purchases, and for one that does not exist', () => {
    const data = twoLists()
    for (const id of ['list_empty', 'missing']) {
      const s = budgetForList(
        { ...data, lists: [...data.lists, list('list_empty')] },
        id,
      )
      expect(s.spentCents).toBe(0)
      expect(s.savedCents).toBe(0)
      expect(s.purchaseCount).toBe(0)
    }
  })

  it('still computes for a list whose items are all bought or skipped (nothing left to buy)', () => {
    const data = twoLists()
    const b = budgetForList(data, 'list_b')
    expect(b.toGo.toGoCents).toBe(0)
    expect(b.spentCents).toBe(4900)
    // Skipped items in a list never count as spent or saved.
    const withSkipped: SnagData = {
      ...data,
      products: [
        ...data.products,
        makeProduct({
          id: 'b3',
          listId: 'list_b',
          status: 'skipped',
          referenceCents: 99900,
        }),
      ],
    }
    expect(budgetForList(withSkipped, 'list_b').spentCents).toBe(4900)
    expect(budgetForList(withSkipped, 'list_b').savedCents).toBe(-100)
  })

  it('ignores purchases of products in other lists even when ids look alike', () => {
    const data = twoLists()
    data.purchases.push(
      makePurchase({ id: 'pz', productId: 'a1x', paidCents: 99999 }),
    )
    expect(budgetForList(data, 'list_a').spentCents).toBe(8800)
  })
})
