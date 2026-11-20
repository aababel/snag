import { DEFAULT_SETTINGS, parseSnagData, SEED_PRODUCT_IDS } from '../domain'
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
  it('is at schema version 2', () => {
    expect(SCHEMA_VERSION).toBe(2)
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
