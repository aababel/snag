import {
  createSeedData,
  DEFAULT_SETTINGS,
  parseSnagData,
  SEED_PRODUCT_IDS,
  summarizeBudget,
} from '../domain'
import { fixedClock } from '../shared/test/factories'
import { createMemoryAdapter } from '../shared/storage'
import { createAppStore, SCHEMA_VERSION } from './appStore'

const validate = (value: unknown) => parseSnagData(value)

function v1Data(url?: string) {
  return {
    lists: [{ id: 'list_a', name: 'L', createdAt: '2026-11-19T12:00:00.000Z' }],
    products: [
      {
        id: SEED_PRODUCT_IDS.ugg,
        listId: 'list_a',
        name: 'UGG Classic Ultra Mini Platform',
        referenceCents: 17495,
        targetCents: 14500,
        considerCents: null,
        availability: 'unknown',
        status: 'wanted',
        createdAt: '2026-11-19T12:00:00.000Z',
        updatedAt: '2026-11-19T12:00:00.000Z',
        ...(url ? { url } : {}),
      },
    ],
    observations: [],
    purchases: [],
    tasks: [],
    settings: DEFAULT_SETTINGS,
  }
}

describe('app store schema 1 to 2', () => {
  it('is at schema version 6', () => {
    expect(SCHEMA_VERSION).toBe(6)
  })

  it('backfills a saved product link on read without writing', async () => {
    const adapter = createMemoryAdapter()
    const raw = JSON.stringify({ schemaVersion: 1, data: v1Data() })
    await adapter.set('snag:data', raw)

    const read = await createAppStore(adapter).read('data', validate)

    expect(read.ok).toBe(true)
    if (!read.ok || !read.value) throw new Error('read failed')
    expect(read.value.products[0]?.url).toMatch(
      /^https:\/\/www\.nordstrom\.com\//,
    )
    // Reads must not write: the stored bytes are unchanged.
    expect(await adapter.get('snag:data')).toEqual({ ok: true, value: raw })
  })

  it('keeps a link the user saved', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set(
      'snag:data',
      JSON.stringify({
        schemaVersion: 1,
        data: v1Data('https://example.com/mine'),
      }),
    )
    const read = await createAppStore(adapter).read('data', validate)
    if (!read.ok || !read.value) throw new Error('read failed')
    expect(read.value.products[0]?.url).toBe('https://example.com/mine')
  })
})

describe('app store schema 2 to 3', () => {
  it('adds the default suggestion discount to saved settings, without writing', async () => {
    const adapter = createMemoryAdapter()
    const old = v1Data('https://example.com/mine')
    const raw = JSON.stringify({
      schemaVersion: 2,
      data: {
        ...old,
        settings: { budgetCents: 90000, considerMarginPercent: 10 },
      },
    })
    await adapter.set('snag:data', raw)

    const read = await createAppStore(adapter).read('data', validate)

    if (!read.ok || !read.value) throw new Error('read failed')
    expect(read.value.settings).toEqual({
      budgetCents: 90000,
      considerMarginPercent: 10,
      suggestionDiscountPercent: 20,
    })
    expect(read.value.products[0]?.url).toBe('https://example.com/mine')
    expect(await adapter.get('snag:data')).toEqual({ ok: true, value: raw })
  })

  it('migrates a schema 1 save through both steps', async () => {
    const adapter = createMemoryAdapter()
    const old = v1Data()
    await adapter.set(
      'snag:data',
      JSON.stringify({
        schemaVersion: 1,
        data: {
          ...old,
          settings: { budgetCents: null, considerMarginPercent: 15 },
        },
      }),
    )
    const read = await createAppStore(adapter).read('data', validate)
    if (!read.ok || !read.value) throw new Error('read failed')
    expect(read.value.settings.suggestionDiscountPercent).toBe(20)
    expect(read.value.products[0]?.url).toMatch(/nordstrom/)
  })
})

describe('app store schema 3 to 4', () => {
  const legacy = (over: Record<string, unknown> = {}) => ({
    id: 'purchase_a',
    productId: 'product_a',
    purchasedOn: '2026-11-01',
    itemCents: 8800,
    discountCents: 2000,
    taxCents: 500,
    shippingCents: 300,
    returnDeadline: null,
    recordedAt: '2026-11-01T12:00:00.000Z',
    ...over,
  })
  const dataWith = (purchases: unknown[]) => {
    const seed = createSeedData(fixedClock)
    return {
      ...seed,
      products: [
        // The seed's hoodie is bought; this legacy data had no such purchase.
        ...seed.products.filter(
          (p) => p.id !== 'product_a' && p.id !== SEED_PRODUCT_IDS.hoodie,
        ),
        {
          id: 'product_a',
          listId: seed.lists[0]?.id,
          name: 'Old purchase',
          referenceCents: 8800,
          targetCents: null,
          considerCents: null,
          availability: 'in-stock',
          status: 'purchased',
          createdAt: '2026-11-01T12:00:00.000Z',
          updatedAt: '2026-11-01T12:00:00.000Z',
        },
      ],
      purchases,
    }
  }

  async function readSaved(purchases: unknown[]) {
    const adapter = createMemoryAdapter()
    const raw = JSON.stringify({
      schemaVersion: 3,
      data: dataWith(purchases),
    })
    await adapter.set('snag:data', raw)
    const read = await createAppStore(adapter).read('data', validate)
    return { adapter, raw, read }
  }

  it('turns item and discount into the price paid; the total is unchanged; nothing is written', async () => {
    const { adapter, raw, read } = await readSaved([
      legacy(),
      legacy({
        id: 'purchase_b',
        productId: 'product_seed-supreme-fleece-backpack',
        itemCents: 10000,
        discountCents: null,
        taxCents: null,
        shippingCents: null,
      }),
    ])
    if (!read.ok || !read.value) throw new Error('read failed')
    const [a, backpack] = read.value.purchases
    expect(a?.paidCents).toBe(6800)
    expect(summarizeBudget(read.value).spentCents).toBe(
      8800 - 2000 + 500 + 300 + 10000,
    )
    expect(backpack?.paidCents).toBe(10000) // reference $100, paid $100: saves $0
    expect(a).not.toHaveProperty('discountCents')
    expect(await adapter.get('snag:data')).toEqual({ ok: true, value: raw })
  })

  it('still loads a record whose discount was larger than the price, with a note and $0 paid', async () => {
    const { read } = await readSaved([
      legacy({ itemCents: 1000, discountCents: 1500, taxCents: 100 }),
      legacy({
        id: 'purchase_b',
        productId: 'product_seed-supreme-fleece-backpack',
        itemCents: 10000,
        discountCents: null,
        taxCents: null,
        shippingCents: null,
      }),
    ])
    if (!read.ok || !read.value) throw new Error('read failed')
    const [p] = read.value.purchases
    expect(p?.paidCents).toBe(0)
    expect(p?.note).toMatch(/discount.*larger than the item price/i)
  })
})

describe('app store schema 4 to 5', () => {
  it('loads saved schema 4 data as it was and writes nothing', async () => {
    const adapter = createMemoryAdapter()
    // What a phone holds today: the old seed, hoodie unbought, every price known.
    const seed = createSeedData(fixedClock)
    const data = {
      ...seed,
      products: seed.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.hoodie
          ? { ...p, status: 'wanted', referenceCents: 8500 }
          : p,
      ),
      purchases: seed.purchases.filter(
        (p) => p.productId !== SEED_PRODUCT_IDS.hoodie,
      ),
    }
    const raw = JSON.stringify({ schemaVersion: 4, data })
    await adapter.set('snag:data', raw)
    const read = await createAppStore(adapter).read('data', validate)
    if (!read.ok || !read.value) throw new Error('read failed')
    expect(read.value).toEqual(data)
    expect(await adapter.get('snag:data')).toEqual({ ok: true, value: raw })
  })
})

describe('app store schema 5 to 6', () => {
  it('loads saved schema 5 data: every price becomes owner-entered, history intact, nothing written', async () => {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    const { priceChecks: _unused, ...rest } = seed
    void _unused
    const observations = [
      {
        id: 'observation_a',
        productId: SEED_PRODUCT_IDS.ugg,
        observedCents: 16000,
        observedOn: '2026-11-10',
        recordedAt: '2026-11-10T12:00:00.000Z',
      },
      {
        id: 'observation_b',
        productId: SEED_PRODUCT_IDS.ugg,
        observedCents: 15500,
        observedOn: '2026-11-12',
        recordedAt: '2026-11-12T12:00:00.000Z',
        retailer: 'Nordstrom',
        note: 'Black Friday preview',
      },
    ]
    const raw = JSON.stringify({
      schemaVersion: 5,
      data: { ...rest, observations },
    })
    await adapter.set('snag:data', raw)
    const read = await createAppStore(adapter).read('data', validate)
    if (!read.ok || !read.value) throw new Error('read failed')
    expect(read.value.priceChecks).toEqual([])
    expect(read.value.observations).toEqual(
      observations.map((o) => ({
        ...o,
        source: 'manual',
        confidence: 'owner-entered',
      })),
    )
    expect(await adapter.get('snag:data')).toEqual({ ok: true, value: raw })
  })
})
