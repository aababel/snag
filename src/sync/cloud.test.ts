import type { SupabaseClient } from '@supabase/supabase-js'
import { createSeedData, SEED_LIST_ID, SEED_PRODUCT_IDS } from '../domain'
import { fixedClock, makeObservation } from '../shared/test/factories'
import { classifyError, createSupabaseRepository } from './cloud'
import { fullPush, localEntries, keyOf } from './plan'
import { fromRow, toRow, type Row, type TableName } from './rows'

const USER = '11111111-1111-1111-1111-111111111111'

interface Call {
  table: string
  op: string
  args: unknown[]
}

/** The few Supabase calls the repository uses, backed by arrays. */
function fakeClient(initial: Record<string, Row[]> = {}) {
  const tables: Record<string, Row[]> = {}
  for (const [t, rows] of Object.entries(initial)) tables[t] = [...rows]
  const calls: Call[] = []
  const failures: Record<
    string,
    { message: string; code?: string; status?: number }
  > = {}
  let clock = 0

  function builder(table: string) {
    let op = 'select'
    let payload: Row[] = []
    let options: { onConflict?: string; ignoreDuplicates?: boolean } = {}
    let range: [number, number] | null = null
    let filter: ((r: Row) => boolean) | null = null
    let wantRows = false
    const api = {
      select(cols?: string) {
        if (op === 'select') calls.push({ table, op: 'select', args: [cols] })
        wantRows = true
        return api
      },
      order() {
        return api
      },
      range(a: number, b: number) {
        range = [a, b]
        return api
      },
      upsert(rows: Row[], opts: typeof options) {
        op = 'upsert'
        payload = rows
        options = opts
        calls.push({ table, op, args: [rows, opts] })
        return api
      },
      delete() {
        op = 'delete'
        return api
      },
      in(col: string, ids: string[]) {
        filter = (r) => ids.includes(String(r[col]))
        calls.push({ table, op: 'delete', args: [col, ids] })
        return api
      },
      eq(col: string, value: unknown) {
        filter = (r) => r[col] === value
        calls.push({ table, op: 'delete', args: [col, value] })
        return api
      },
      then(resolve: (v: unknown) => void) {
        const failure = failures[`${table}:${op}`]
        if (failure) return resolve({ data: null, error: failure })
        const rows = (tables[table] ??= [])
        if (op === 'select') {
          const [a, b] = range ?? [0, 999]
          return resolve({ data: rows.slice(a, b + 1), error: null })
        }
        if (op === 'upsert') {
          const out: Row[] = []
          for (const row of payload) {
            const keyCols = (options.onConflict ?? 'id').split(',')
            const same = (r: Row) => keyCols.every((c) => r[c] === row[c])
            const existing = rows.findIndex(same)
            if (existing >= 0 && options.ignoreDuplicates) continue
            clock += 1
            const stored = {
              ...row,
              updated_at: new Date(
                Date.UTC(2026, 10, 23, 12, 0, 0) + clock * 1000,
              ).toISOString(),
            }
            if (existing >= 0) rows[existing] = stored
            else rows.push(stored)
            out.push(stored)
          }
          return resolve({ data: wantRows ? out : null, error: null })
        }
        tables[table] = rows.filter((r) => !(filter?.(r) ?? false))
        return resolve({ data: null, error: null })
      },
    }
    return api
  }

  const client = {
    from: (table: string) => builder(table),
  } as unknown as SupabaseClient
  return { client, tables, calls, failures }
}

const seed = () => createSeedData(fixedClock)

describe('rows: mapping to and from the database', () => {
  it.each([
    ['lists', seed().lists[0]!],
    ['products', seed().products[1]!],
    ['purchases', seed().purchases[1]!],
    [
      'price_observations',
      makeObservation({
        productId: 'p',
        source: 'auto',
        confidence: 'auto-variant-matched',
        checkedUrl: 'https://shop.example.com/x',
        pageAvailability: 'in-stock',
      }),
    ],
    [
      'tasks',
      {
        id: 'task_1',
        title: 'Check',
        kind: 'promotion' as const,
        dueOn: '2026-11-27',
        productId: null,
        done: false,
        completedAt: null,
        sourceNote: 'Announced by the store',
        createdAt: '2026-11-19T12:00:00.000Z',
      },
    ],
    [
      'price_checks',
      {
        id: 'check_1',
        productId: 'p',
        checkedAt: '2026-11-23T12:00:00.000Z',
        url: 'https://shop.example.com/x',
        outcome: 'failed' as const,
        failureKind: 'blocked' as const,
        reason: 'The store blocked the request.',
      },
    ],
    [
      'settings',
      {
        budgetCents: null,
        considerMarginPercent: 15,
        suggestionDiscountPercent: 20,
      },
    ],
  ] as const)('%s round-trips exactly', (table, record) => {
    const row = {
      ...toRow(table as TableName, record),
      updated_at: '2026-11-23T12:00:00+00:00',
    }
    const back = fromRow(table as TableName, row)
    expect(back).toEqual({ ok: true, value: record })
  })

  it('keeps money as integer cents and null as "not set", never zero', () => {
    const product = seed().products.find(
      (p) => p.id === SEED_PRODUCT_IDS.hoodie,
    )!
    const row = toRow('products', product)
    expect(row.reference_cents).toBeNull()
    expect(row.target_cents).toBeNull()
    const ugg = toRow(
      'products',
      seed().products.find((p) => p.id === SEED_PRODUCT_IDS.ugg)!,
    )
    expect(ugg.reference_cents).toBe(17495)
    const purchase = toRow('purchases', seed().purchases[1]!)
    expect(purchase.paid_cents).toBeNull() // bought, price paid unknown
  })

  it('writes the schema version on every row', () => {
    expect(toRow('lists', seed().lists[0]!).schema_version).toBe(6)
  })

  it('normalises database timestamps to ISO with a Z', () => {
    const row = {
      ...toRow('lists', seed().lists[0]!),
      created_at: '2026-11-19T12:00:00+00:00',
    }
    const back = fromRow('lists', row)
    expect(back.ok && (back.value as { createdAt: string }).createdAt).toBe(
      '2026-11-19T12:00:00.000Z',
    )
  })

  it('refuses rows that break the app rules, instead of half-applying them', () => {
    const bad = (over: Row) =>
      fromRow('price_observations', {
        ...toRow('price_observations', makeObservation()),
        ...over,
      })
    expect(bad({ confidence: 'verified' }).ok).toBe(false)
    expect(bad({ confidence: 'live' }).ok).toBe(false)
    expect(bad({ source: 'auto' }).ok).toBe(false) // an automatic price must name its page
    expect(bad({ observed_cents: -1 }).ok).toBe(false)
    expect(bad({ observed_cents: 10.5 }).ok).toBe(false)
    expect(
      fromRow('products', {
        ...toRow('products', seed().products[1]!),
        status: 'bought',
      }).ok,
    ).toBe(false)
    expect(
      fromRow('lists', {
        ...toRow('lists', seed().lists[0]!),
        created_at: 'yesterday',
      }).ok,
    ).toBe(false)
  })

  it('refuses rows written by a newer version of Snag', () => {
    const row = { ...toRow('lists', seed().lists[0]!), schema_version: 7 }
    const result = fromRow('lists', row)
    expect(result.ok).toBe(false)
    expect(!result.ok && result.error).toMatch(/newer version/)
  })
})

describe('createSupabaseRepository.push', () => {
  it('upserts parents before children, with user_id and the (user_id,id) conflict target', async () => {
    const fake = fakeClient()
    const repo = createSupabaseRepository(fake.client, USER)
    const result = await repo.push(fullPush(seed()))
    expect(result.error).toBeNull()
    const order = fake.calls
      .filter((c) => c.op === 'upsert')
      .map((c) => c.table)
    expect(order).toEqual(['lists', 'products', 'purchases', 'settings'])
    const productsCall = fake.calls.find(
      (c) => c.table === 'products' && c.op === 'upsert',
    )!
    const [rows, options] = productsCall.args as [Row[], { onConflict: string }]
    expect(options.onConflict).toBe('user_id,id')
    expect(rows.every((r) => r.user_id === USER)).toBe(true)
    expect(result.applied).toHaveLength(localEntries(seed()).size)
    expect(result.applied.every((a) => a.updatedAt !== null)).toBe(true)
  })

  it('never sends a secret or service key: the repository only holds a client and an id', () => {
    expect(createSupabaseRepository.length).toBe(2)
  })

  it('writes append-only history with ignoreDuplicates so an existing row is never rewritten', async () => {
    const fake = fakeClient()
    const repo = createSupabaseRepository(fake.client, USER)
    const data = {
      ...seed(),
      observations: [
        makeObservation({
          id: 'observation_1',
          productId: SEED_PRODUCT_IDS.ugg,
        }),
      ],
    }
    await repo.push(fullPush(data))
    const call = fake.calls.find(
      (c) => c.table === 'price_observations' && c.op === 'upsert',
    )!
    expect(
      (call.args[1] as { ignoreDuplicates: boolean }).ignoreDuplicates,
    ).toBe(true)
    // A second push of the same row changes nothing and reports no new time.
    const again = await repo.push(fullPush(data))
    expect(again.error).toBeNull()
    expect(
      again.applied.find(
        (a) => a.key === keyOf('price_observations', 'observation_1'),
      )?.updatedAt,
    ).toBeNull()
    expect(fake.tables.price_observations).toHaveLength(1)
  })

  it('stops at the first failing write and reports what was applied', async () => {
    const fake = fakeClient()
    fake.failures['products:upsert'] = { message: 'permission denied' }
    const repo = createSupabaseRepository(fake.client, USER)
    const result = await repo.push(fullPush(seed()))
    expect(result.error).toMatchObject({ kind: 'server' })
    expect(result.applied.map((a) => a.key)).toEqual([
      keyOf('lists', SEED_LIST_ID),
    ])
    expect(
      fake.calls.some((c) => c.table === 'purchases' && c.op === 'upsert'),
    ).toBe(false)
  })

  it('deletes children before parents, by id', async () => {
    const fake = fakeClient()
    const repo = createSupabaseRepository(fake.client, USER)
    await repo.push({
      upserts: [],
      deletes: [
        { table: 'lists', id: 'l' },
        { table: 'products', id: 'p' },
        { table: 'purchases', id: 'u' },
      ],
    })
    expect(
      fake.calls.filter((c) => c.op === 'delete').map((c) => c.table),
    ).toEqual(['purchases', 'products', 'lists'])
  })

  it('splits big writes into chunks', async () => {
    const fake = fakeClient()
    const repo = createSupabaseRepository(fake.client, USER)
    const many = Array.from({ length: 450 }, (_, i) =>
      makeObservation({
        id: `observation_${i}`,
        productId: SEED_PRODUCT_IDS.ugg,
      }),
    )
    await repo.push(fullPush({ ...seed(), observations: many }))
    const chunks = fake.calls.filter(
      (c) => c.table === 'price_observations' && c.op === 'upsert',
    )
    expect(chunks.map((c) => (c.args[0] as Row[]).length)).toEqual([
      200, 200, 50,
    ])
  })
})

describe('createSupabaseRepository.pull', () => {
  it('reads every table, validates each row, and returns server times', async () => {
    const fake = fakeClient()
    const repo = createSupabaseRepository(fake.client, USER)
    await repo.push(fullPush(seed()))
    const pulled = await repo.pull()
    if (!pulled.ok) throw new Error(pulled.error.message)
    expect(pulled.value.lists).toHaveLength(1)
    expect(pulled.value.products).toHaveLength(7)
    expect(pulled.value.purchases).toHaveLength(2)
    expect(pulled.value.settings?.record.considerMarginPercent).toBe(15)
    expect(pulled.value.products[0]?.updatedAt).toMatch(/Z$/)
  })

  it('reads more than one page', async () => {
    const rows: Row[] = Array.from({ length: 1500 }, (_, i) => ({
      ...toRow(
        'price_observations',
        makeObservation({ id: `observation_${i}`, productId: 'p' }),
      ),
      id: `observation_${i}`,
      user_id: USER,
      updated_at: '2026-11-23T12:00:00+00:00',
    }))
    const fake = fakeClient({ price_observations: rows })
    const pulled = await createSupabaseRepository(fake.client, USER).pull()
    if (!pulled.ok) throw new Error('pull failed')
    expect(pulled.value.observations).toHaveLength(1500)
  })

  it('refuses the whole pull if one row is invalid, so nothing is half-applied', async () => {
    const fake = fakeClient({
      lists: [
        {
          ...toRow('lists', seed().lists[0]!),
          id: 'list_ok',
          user_id: USER,
          updated_at: '2026-11-23T12:00:00+00:00',
        },
      ],
      products: [
        {
          ...toRow('products', seed().products[1]!),
          id: 'p',
          user_id: USER,
          status: 'bought',
          updated_at: '2026-11-23T12:00:00+00:00',
        },
      ],
    })
    const pulled = await createSupabaseRepository(fake.client, USER).pull()
    expect(pulled).toMatchObject({ ok: false, error: { kind: 'invalid-data' } })
  })

  it('classifies failures: offline, expired sign-in, other', async () => {
    const fake = fakeClient()
    fake.failures['lists:select'] = { message: 'TypeError: Failed to fetch' }
    expect(
      await createSupabaseRepository(fake.client, USER).pull(),
    ).toMatchObject({ ok: false, error: { kind: 'blocked' } })
    fake.failures['lists:select'] = { message: 'JWT expired', code: 'PGRST301' }
    expect(
      await createSupabaseRepository(fake.client, USER).pull(),
    ).toMatchObject({ ok: false, error: { kind: 'auth' } })
    fake.failures['lists:select'] = { message: 'relation does not exist' }
    expect(
      await createSupabaseRepository(fake.client, USER).pull(),
    ).toMatchObject({ ok: false, error: { kind: 'server' } })
    expect(classifyError(undefined)).toMatchObject({ kind: 'server' })
  })

  it('only says offline when the browser is offline, and keeps the browser message otherwise', () => {
    const blocked = classifyError({ message: 'TypeError: Load failed' })
    expect(blocked.kind).toBe('blocked')
    expect(blocked.message).toContain('Load failed')
    expect(blocked.message).not.toContain('offline')
    vi.spyOn(navigator, 'onLine', 'get').mockReturnValue(false)
    expect(classifyError({ message: 'TypeError: Load failed' })).toEqual({
      kind: 'network',
      message: 'You appear to be offline.',
    })
    vi.restoreAllMocks()
  })
})

describe('createSupabaseRepository.deleteAll', () => {
  it('deletes only this owner’s lists (cascading) and settings', async () => {
    const fake = fakeClient()
    const repo = createSupabaseRepository(fake.client, USER)
    await repo.push(fullPush(seed()))
    const result = await repo.deleteAll()
    expect(result.ok).toBe(true)
    const deletes = fake.calls.filter((c) => c.op === 'delete')
    expect(deletes.map((c) => [c.table, c.args[0], c.args[1]])).toEqual([
      ['lists', 'user_id', USER],
      ['settings', 'user_id', USER],
    ])
    expect(fake.tables.lists).toEqual([])
  })
})
