import {
  createSeedData,
  SEED_PRODUCT_IDS,
  parseSnagData,
  type SnagData,
} from '../domain'
import {
  counterTokens,
  fixedClock,
  makeObservation,
} from '../shared/test/factories'
import {
  concatData,
  emptyMeta,
  emptyRemote,
  fullPush,
  hashRecord,
  isEmptySummary,
  isPristineSeed,
  pendingCount,
  planSync,
  remapForKeepBoth,
  summarize,
  updateStamps,
} from './plan'

const seed = () => createSeedData(fixedClock)

describe('hashRecord', () => {
  it('is the same for the same content in any key order, and differs when content differs', () => {
    expect(hashRecord({ a: 1, b: { c: [1, 2], d: null } })).toBe(
      hashRecord({ b: { d: null, c: [1, 2] }, a: 1 }),
    )
    expect(hashRecord({ a: 1 })).not.toBe(hashRecord({ a: 2 }))
    expect(hashRecord({ a: 1, b: undefined })).toBe(hashRecord({ a: 1 }))
    expect(hashRecord({ a: null })).not.toBe(hashRecord({}))
  })
})

describe('summaries and the sample-data check', () => {
  it('counts what is there', () => {
    expect(summarize(seed())).toEqual({
      lists: 1,
      items: 7,
      purchases: 2,
      observations: 0,
      tasks: 0,
    })
    expect(
      isEmptySummary({
        lists: 0,
        items: 0,
        purchases: 0,
        observations: 0,
        tasks: 0,
      }),
    ).toBe(true)
  })

  it('recognises untouched sample data even when created at another time', () => {
    const later = createSeedData({ nowIso: () => '2026-12-01T00:00:00.000Z' })
    expect(isPristineSeed(later, seed())).toBe(true)
  })

  it('does not call edited, extended or priced data "sample only"', () => {
    const edited = {
      ...seed(),
      products: seed().products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg ? { ...p, targetCents: 1 } : p,
      ),
    }
    expect(isPristineSeed(edited, seed())).toBe(false)
    expect(
      isPristineSeed(
        {
          ...seed(),
          observations: [makeObservation({ productId: SEED_PRODUCT_IDS.ugg })],
        },
        seed(),
      ),
    ).toBe(false)
    expect(
      isPristineSeed(
        { ...seed(), products: seed().products.slice(1), purchases: [] },
        seed(),
      ),
    ).toBe(false)
    expect(
      isPristineSeed(
        { ...seed(), settings: { ...seed().settings, budgetCents: 5 } },
        seed(),
      ),
    ).toBe(false)
  })
})

describe('keep both', () => {
  it('re-identifies everything consistently so the result is valid and collides with nothing', () => {
    const data = {
      ...seed(),
      observations: [
        makeObservation({
          id: 'observation_1',
          productId: SEED_PRODUCT_IDS.ugg,
        }),
      ],
      priceChecks: [
        {
          id: 'check_1',
          productId: SEED_PRODUCT_IDS.ugg,
          checkedAt: '2026-11-23T12:00:00.000Z',
          url: 'https://shop.example.com/p',
          outcome: 'ok' as const,
          observationId: 'observation_1',
        },
      ],
      tasks: [
        {
          id: 'task_1',
          title: 'Look',
          kind: 'custom' as const,
          dueOn: null,
          productId: SEED_PRODUCT_IDS.ugg,
          done: false,
          completedAt: null,
          sourceNote: null,
          createdAt: '2026-11-19T12:00:00.000Z',
        },
      ],
    }
    const copy = remapForKeepBoth(data, counterTokens())
    expect(copy.lists[0]?.name).toBe('Christmas 2026 (from this device)')
    const all = (d: SnagData) =>
      [
        ...d.lists,
        ...d.products,
        ...d.observations,
        ...d.priceChecks,
        ...d.purchases,
        ...d.tasks,
      ].map((r) => r.id)
    const ids = all(copy)
    const oldIds = new Set(all(data))
    expect(ids.some((id) => oldIds.has(id))).toBe(false)
    expect(new Set(ids).size).toBe(ids.length)
    const both = concatData(seed(), copy)
    expect(parseSnagData(both).ok).toBe(true)
    expect(both.lists).toHaveLength(2)
    expect(both.products).toHaveLength(14)
    expect(copy.observations[0]?.observedCents).toBe(9000)
  })

  it('truncates a very long list name rather than failing validation', () => {
    const data = {
      ...seed(),
      lists: [{ ...seed().lists[0]!, name: 'x'.repeat(200) }],
    }
    expect(remapForKeepBoth(data, counterTokens()).lists[0]?.name).toHaveLength(
      200,
    )
  })
})

describe('planSync', () => {
  const now = '2026-11-23T12:00:00.000Z'
  const remoteOf = (data = seed(), at = '2026-11-23T10:00:00.000Z') => {
    const r = emptyRemote()
    r.lists = data.lists.map((record) => ({ record, updatedAt: at }))
    r.products = data.products.map((record) => ({ record, updatedAt: at }))
    r.purchases = data.purchases.map((record) => ({ record, updatedAt: at }))
    r.settings = { record: data.settings, updatedAt: at }
    return r
  }

  it('with identical sides it changes and pushes nothing and settles everything', () => {
    const plan = planSync({
      local: seed(),
      remote: remoteOf(),
      meta: emptyMeta('u'),
      now,
    })
    if (!plan.ok) throw new Error(plan.error)
    expect(plan.value.localChanged).toBe(false)
    expect(plan.value.push).toEqual({ upserts: [], deletes: [] })
    expect(Object.keys(plan.value.settled)).toHaveLength(11)
  })

  it('a record never synced and only here is an upload, not a deletion', () => {
    const plan = planSync({
      local: seed(),
      remote: emptyRemote(),
      meta: emptyMeta('u'),
      now,
    })
    if (!plan.ok) throw new Error(plan.error)
    expect(plan.value.push.upserts).toHaveLength(11)
    expect(plan.value.localDeletes).toBe(0)
    expect(plan.value.merged).toEqual(seed())
  })

  it('fullPush lists parents before children', () => {
    const tables = fullPush(seed()).upserts.map((u) => u.table)
    expect(tables.indexOf('lists')).toBeLessThan(tables.indexOf('products'))
    expect(tables.indexOf('products')).toBeLessThan(tables.indexOf('purchases'))
  })

  it('pendingCount counts changed, new and removed records', () => {
    const meta = emptyMeta('u')
    expect(pendingCount(seed(), null)).toBe(11)
    const plan = planSync({ local: seed(), remote: remoteOf(), meta, now })
    const base = plan.ok ? plan.value.settled : {}
    const synced = { ...meta, base }
    expect(pendingCount(seed(), synced)).toBe(0)
    expect(
      pendingCount(
        { ...seed(), products: seed().products.slice(1), purchases: [] },
        synced,
      ),
    ).toBeGreaterThan(0)
  })

  it('updateStamps stamps a changed record once and forgets it when it matches the base again', () => {
    const plan = planSync({
      local: seed(),
      remote: remoteOf(),
      meta: emptyMeta('u'),
      now,
    })
    if (!plan.ok) throw new Error('plan failed')
    const meta = { ...emptyMeta('u'), base: plan.value.settled }
    const edited = {
      ...seed(),
      products: seed().products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg ? { ...p, name: 'x' } : p,
      ),
    }
    const once = updateStamps(meta, edited, '2026-11-23T12:00:00.000Z')
    const twice = updateStamps(once, edited, '2026-11-23T13:00:00.000Z')
    expect(Object.keys(once.stamps)).toEqual([
      `products:${SEED_PRODUCT_IDS.ugg}`,
    ])
    expect(twice.stamps).toEqual(once.stamps) // the first change time is kept
    expect(updateStamps(twice, seed(), 'later').stamps).toEqual({})
  })
})
