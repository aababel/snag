import { createSeedData, SEED_PRODUCT_IDS, type SnagData } from '../../domain'
import { SCHEMA_VERSION } from '../../app/appStore'
import { fixedClock, makeObservation } from '../../shared/test/factories'
import {
  createExport,
  describeData,
  exportFilename,
  MAX_IMPORT_BYTES,
  parseImport,
} from './backup'

const NOW = '2026-11-19T12:00:00.000Z'
const TODAY = '2026-11-19'
const seed = () => createSeedData(fixedClock)

describe('export and import round trip', () => {
  it('restores exactly what was exported', () => {
    const data = seed()
    const result = parseImport(createExport(data, NOW), TODAY)
    expect(result).toEqual({ ok: true, value: { data, exportedAt: NOW } })
  })

  it('writes a labelled, versioned file', () => {
    const file = JSON.parse(createExport(seed(), NOW)) as Record<
      string,
      unknown
    >
    expect(file).toMatchObject({
      app: 'snag',
      schemaVersion: SCHEMA_VERSION,
      exportedAt: NOW,
    })
    expect(exportFilename('2026-11-19')).toBe('snag-backup-2026-11-19.json')
  })

  it('imports a schema 1 backup and fills the seed product links', () => {
    const data = seed()
    const file = JSON.parse(createExport(data, NOW)) as {
      data: { products: Record<string, unknown>[] }
    }
    const old = {
      ...file,
      schemaVersion: 1,
      data: {
        ...file.data,
        products: file.data.products.map((product) => {
          const copy = { ...product }
          delete copy.url // schema 1 had no seed links
          return copy
        }),
      },
    }
    const result = parseImport(JSON.stringify(old), TODAY)
    expect(result).toEqual({ ok: true, value: { data, exportedAt: NOW } })
  })

  it('imports a schema 2 backup and adds the default suggestion discount', () => {
    const data = seed()
    const file = JSON.parse(createExport(data, NOW)) as {
      data: { settings: Record<string, unknown> }
    }
    delete file.data.settings.suggestionDiscountPercent // schema 2 had none
    const result = parseImport(
      JSON.stringify({ ...file, schemaVersion: 2 }),
      TODAY,
    )
    expect(result).toEqual({ ok: true, value: { data, exportedAt: NOW } })
  })

  it('rejects a backup whose suggestion discount is out of range', () => {
    const file = JSON.parse(createExport(seed(), NOW)) as {
      data: { settings: Record<string, unknown> }
    }
    file.data.settings.suggestionDiscountPercent = 95
    const result = parseImport(JSON.stringify(file), TODAY)
    expect(result.ok).toBe(false)
  })

  it('round-trips an empty dataset', () => {
    const empty = { ...seed(), lists: [], products: [], purchases: [] }
    expect(parseImport(createExport(empty, NOW), TODAY).ok).toBe(true)
  })
})

describe('parseImport rejects bad files with a reason and without throwing', () => {
  function reason(text: string): string {
    const result = parseImport(text, TODAY)
    if (result.ok) throw new Error('expected a rejection')
    return result.error
  }

  it('malformed JSON', () => {
    expect(reason('{nope')).toMatch(/not valid JSON/)
    expect(reason('')).toMatch(/not valid JSON/)
  })

  it('JSON that is not a Snag backup', () => {
    for (const text of ['[]', 'null', '42', '"hi"', '{}', '{"app":"other"}']) {
      expect(reason(text)).toMatch(/not a Snag backup/)
    }
  })

  it('a backup from a newer or older version', () => {
    const file = JSON.parse(createExport(seed(), NOW)) as Record<
      string,
      unknown
    >
    expect(
      reason(JSON.stringify({ ...file, schemaVersion: SCHEMA_VERSION + 1 })),
    ).toMatch(/newer version/)
    expect(reason(JSON.stringify({ ...file, schemaVersion: 0 }))).toMatch(
      /not a Snag backup/,
    )
  })

  it('valid envelope with invalid data', () => {
    const file = JSON.parse(createExport(seed(), NOW)) as {
      data: { products: { referenceCents: unknown }[] }
    }
    file.data.products[0]!.referenceCents = -5
    expect(reason(JSON.stringify(file))).toMatch(
      /data Snag cannot use.*referenceCents/,
    )
  })

  it('data that breaks cross-record rules', () => {
    const file = JSON.parse(createExport(seed(), NOW)) as {
      data: { lists: unknown[] }
    }
    file.data.lists = []
    expect(reason(JSON.stringify(file))).toMatch(/list that does not exist/)
  })

  it('files that are too large', () => {
    expect(reason('x'.repeat(MAX_IMPORT_BYTES + 1))).toMatch(/too large/)
  })

  it('does not let a __proto__ key pollute anything', () => {
    const file = createExport(seed(), NOW).replace(
      '"app": "snag"',
      '"app": "snag", "__proto__": {"polluted": true}',
    )
    const result = parseImport(file, TODAY)
    expect(({} as Record<string, unknown>).polluted).toBeUndefined()
    if (result.ok) {
      expect(
        (result.value.data as unknown as Record<string, unknown>).polluted,
      ).toBeUndefined()
    }
  })
})

describe('describeData', () => {
  it('counts with correct plurals', () => {
    expect(describeData(seed())).toBe(
      '1 list, 7 items, 0 prices, 2 purchases, 0 tasks',
    )
  })
})

describe('parseImport rejects data that is valid in shape but implausible', () => {
  const UGG = SEED_PRODUCT_IDS.ugg
  function reasonFor(change: (data: SnagData) => SnagData): string {
    const result = parseImport(createExport(change(seed()), NOW), TODAY)
    if (result.ok) throw new Error('expected a rejection')
    return result.error
  }
  const withObservation =
    (o: Parameters<typeof makeObservation>[0]) =>
    (data: SnagData): SnagData => ({
      ...data,
      observations: [makeObservation({ productId: UGG, ...o })],
    })
  const task = (over: Record<string, unknown>) => ({
    id: 'task_1',
    title: 'Check price',
    kind: 'price-check' as const,
    dueOn: '2026-12-01',
    productId: null,
    done: false,
    completedAt: null,
    sourceNote: null,
    createdAt: '2026-11-01T10:00:00.000Z',
    ...over,
  })

  it('accepts a plausible price seen today', () => {
    const text = createExport(
      withObservation({ observedOn: TODAY })(seed()),
      NOW,
    )
    expect(parseImport(text, TODAY).ok).toBe(true)
  })

  it('observations dated in the future', () => {
    expect(reasonFor(withObservation({ observedOn: '2027-01-01' }))).toMatch(
      /future/i,
    )
  })

  it('a $0 observed price', () => {
    expect(reasonFor(withObservation({ observedCents: 0 }))).toMatch(/\$0/)
  })

  it('purchases dated in the future', () => {
    expect(
      reasonFor((d) => ({
        ...d,
        purchases: d.purchases.map((p) => ({
          ...p,
          purchasedOn: '2027-01-01',
        })),
      })),
    ).toMatch(/future/i)
  })

  it('a return deadline before the purchase date', () => {
    expect(
      reasonFor((d) => ({
        ...d,
        purchases: d.purchases.map((p) => ({
          ...p,
          purchasedOn: '2026-11-10',
          returnDeadline: '2026-11-01',
        })),
      })),
    ).toMatch(/return deadline/i)
  })

  it('an old backup whose discount exceeds the item price is imported with a visible note, not rejected or clamped in silence', () => {
    const file = JSON.parse(createExport(seed(), NOW)) as {
      schemaVersion: number
      data: { purchases: Record<string, unknown>[] }
    }
    file.schemaVersion = 3
    const rest = { ...file.data.purchases[0] }
    delete rest.paidCents
    file.data.purchases = [
      { ...rest, itemCents: 0, discountCents: 100 },
      ...file.data.purchases.slice(1), // the hoodie, price paid unknown
    ]
    const result = parseImport(JSON.stringify(file), TODAY)
    if (!result.ok) throw new Error(result.error)
    const [purchase] = result.value.data.purchases
    expect(purchase?.paidCents).toBe(0)
    expect(purchase?.note).toMatch(/discount.*larger than the item price/i)
  })

  it('a task completed before it was created, or done without a completion time', () => {
    expect(
      reasonFor((d) => ({
        ...d,
        tasks: [task({ done: true, completedAt: '2026-10-01T10:00:00.000Z' })],
      })),
    ).toMatch(/completed before/i)
    expect(reasonFor((d) => ({ ...d, tasks: [task({ done: true })] }))).toMatch(
      /completion/i,
    )
    expect(
      reasonFor((d) => ({
        ...d,
        tasks: [task({ completedAt: '2026-11-05T10:00:00.000Z' })],
      })),
    ).toMatch(/completion/i)
  })

  it('allows finishing a task before its due date', () => {
    const text = createExport(
      {
        ...seed(),
        tasks: [task({ done: true, completedAt: '2026-11-05T10:00:00.000Z' })],
      },
      NOW,
    )
    expect(parseImport(text, TODAY).ok).toBe(true)
  })

  it('image links that are not https', () => {
    expect(
      reasonFor((d) => ({
        ...d,
        products: d.products.map((p) => ({
          ...p,
          imageUrl: 'http://example.com/a.png',
        })),
      })),
    ).toMatch(/https/i)
  })
})
