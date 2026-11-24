import { createSeedData, SEED_PRODUCT_IDS, type SnagData } from '../../domain'
import {
  fixedClock,
  makeObservation,
  makePurchase,
} from '../../shared/test/factories'
import { createExport, MAX_IMPORT_BYTES, parseImport } from './backup'

const NOW = '2026-11-19T12:00:00.000Z'
const TODAY = '2026-11-19'

/** A dataset that exercises more than the seed does. */
function richData(): SnagData {
  const data = createSeedData(fixedClock)
  return {
    ...data,
    observations: [
      makeObservation({
        id: 'observation_a',
        productId: SEED_PRODUCT_IDS.ugg,
        observedCents: 16000,
        observedOn: '2026-11-10',
      }),
      makeObservation({
        id: 'observation_b',
        productId: SEED_PRODUCT_IDS.ugg,
        observedCents: 15500,
        observedOn: '2026-11-12',
      }),
    ],
    settings: { ...data.settings, budgetCents: 250000 },
  }
}

// Loose on purpose: these tests corrupt the file in ways the types forbid.
/* eslint-disable @typescript-eslint/no-explicit-any */
type Envelope = { schemaVersion: number; data: Record<string, any> }
const envelopeOf = (data: SnagData): Envelope =>
  JSON.parse(createExport(data, NOW)) as Envelope

/** Rewrites a current export as an older schema would have written it. */
function asSchema(version: 1 | 2 | 3 | 4 | 5 | 6, data: SnagData): string {
  const file = envelopeOf(data)
  file.schemaVersion = version
  if (version < 6) {
    // Before schema 6 there was no check log and no price provenance.
    delete file.data.priceChecks
    for (const o of file.data.observations) {
      delete o.source
      delete o.confidence
    }
  }
  if (version < 4) {
    // Before schema 4 a purchase held an item price and a discount.
    file.data.purchases = file.data.purchases.map((p: Record<string, any>) => {
      // An unknown price paid did not exist then; the record stays as it is.
      if (p.paidCents === null) return p
      const { paidCents, ...rest } = p
      return { ...rest, itemCents: paidCents, discountCents: null }
    })
  }
  if (version < 3) delete file.data.settings.suggestionDiscountPercent
  if (version < 2) {
    for (const p of file.data.products) delete p.url
  }
  return JSON.stringify(file)
}

function rejection(text: string): string {
  const result = parseImport(text, TODAY)
  if (result.ok) throw new Error('expected a rejection')
  return result.error
}

describe('export then import across schema versions', () => {
  it.each([1, 2, 3, 4, 5, 6] as const)(
    'a schema %i backup of a fuller dataset imports to the current shape',
    (version) => {
      const data = richData()
      expect(parseImport(asSchema(version, data), TODAY)).toEqual({
        ok: true,
        value: { data, exportedAt: NOW },
      })
    },
  )

  it.each([1, 2, 3, 4, 5, 6] as const)(
    'a schema %i backup of the plain seed imports to the current shape',
    (version) => {
      const data = createSeedData(fixedClock)
      expect(parseImport(asSchema(version, data), TODAY)).toEqual({
        ok: true,
        value: { data, exportedAt: NOW },
      })
    },
  )

  it('keeps the total paid of a discounted purchase exactly the same through the upgrade', () => {
    const data = richData()
    const file = envelopeOf(data)
    file.schemaVersion = 3
    const rest = { ...file.data.purchases[0] }
    delete rest.paidCents
    // Legacy: item $88.00, discount $20.00, tax $5.00, shipping $3.00 = $76.00 paid.
    file.data.purchases = [
      {
        ...rest,
        itemCents: 8800,
        discountCents: 2000,
        taxCents: 500,
        shippingCents: 300,
      },
      ...file.data.purchases.slice(1), // the hoodie, price paid unknown
    ]
    const result = parseImport(JSON.stringify(file), TODAY)
    if (!result.ok) throw new Error(result.error)
    const [purchase] = result.value.data.purchases
    expect(purchase?.paidCents).toBe(6800)
    expect(
      (purchase?.paidCents ?? 0) +
        (purchase?.taxCents ?? 0) +
        (purchase?.shippingCents ?? 0),
    ).toBe(8800 - 2000 + 500 + 300)
  })

  it('keeps a user-entered link when upgrading a schema 1 backup', () => {
    const file = envelopeOf(richData())
    file.schemaVersion = 1
    delete file.data.settings.suggestionDiscountPercent
    file.data.products[1].url = 'https://example.com/mine'
    const result = parseImport(JSON.stringify(file), TODAY)
    if (!result.ok) throw new Error(result.error)
    expect(result.value.data.products[1]?.url).toBe('https://example.com/mine')
  })

  it('round-trips a purchase with every money field', () => {
    const data = richData()
    const backpack = data.purchases[0]
    if (!backpack) throw new Error('seed has a purchase')
    data.purchases[0] = makePurchase({
      ...backpack,
      taxCents: 825,
      shippingCents: 1000,
      purchasedOn: '2026-11-01',
      returnDeadline: '2026-12-01',
    })
    expect(parseImport(createExport(data, NOW), TODAY)).toEqual({
      ok: true,
      value: { data, exportedAt: NOW },
    })
  })
})

describe('malformed backups are rejected with a reason and never throw', () => {
  const MUTATIONS: [string, (file: Envelope) => void, RegExp][] = [
    [
      'products is not a list',
      (f) => (f.data.products = 'nope'),
      /data Snag cannot use/,
    ],
    [
      'a list is missing its name',
      (f) => delete f.data.lists[0].name,
      /data Snag cannot use.*name/,
    ],
    [
      'settings are missing',
      (f) => delete f.data.settings,
      /data Snag cannot use.*settings/,
    ],
    [
      'cents given as a string',
      (f) => (f.data.products[1].referenceCents = '17495'),
      /referenceCents/,
    ],
    [
      'negative cents',
      (f) => (f.data.products[1].referenceCents = -1),
      /referenceCents/,
    ],
    [
      'fractional cents',
      (f) => (f.data.products[1].targetCents = 14500.5),
      /targetCents/,
    ],
    [
      'a huge amount',
      (f) => (f.data.products[1].referenceCents = 1e15),
      /referenceCents/,
    ],
    [
      'an amount beyond safe integers',
      (f) => (f.data.products[1].referenceCents = 2 ** 60),
      /referenceCents/,
    ],
    [
      'a very long name',
      (f) => (f.data.products[1].name = 'x'.repeat(5000)),
      /name/,
    ],
    [
      'a very long note',
      (f) => (f.data.products[1].notes = 'x'.repeat(100_000)),
      /notes/,
    ],
    [
      'duplicate product ids',
      (f) => (f.data.products[2].id = f.data.products[1].id),
      /data Snag cannot use/,
    ],
    [
      'a product pointing at a missing list',
      (f) => (f.data.products[1].listId = 'list_missing'),
      /data Snag cannot use/,
    ],
    [
      'a purchase pointing at a missing product',
      (f) => (f.data.purchases[0].productId = 'product_missing'),
      /data Snag cannot use/,
    ],
    [
      'an observation pointing at a missing product',
      (f) =>
        f.data.observations.push({
          id: 'observation_x',
          productId: 'product_missing',
          observedCents: 100,
          observedOn: '2026-11-01',
          recordedAt: NOW,
        }),
      /data Snag cannot use/,
    ],
    [
      'a suggestion discount of 0',
      (f) => (f.data.settings.suggestionDiscountPercent = 0),
      /suggestionDiscountPercent/,
    ],
    [
      'a javascript: product link',
      (f) => (f.data.products[1].url = 'javascript:alert(1)'),
      /url/,
    ],
  ]

  it.each(MUTATIONS)('%s', (_name, mutate, message) => {
    const file = envelopeOf(richData())
    mutate(file)
    expect(rejection(JSON.stringify(file))).toMatch(message)
  })

  it.each([
    ['an empty file', ''],
    ['whitespace', '   '],
    ['an array', '[]'],
    ['null', 'null'],
    ['a number', '42'],
    ['a string', '"snag"'],
    ['the wrong app', '{"app":"other","schemaVersion":3,"data":{}}'],
    ['no data', '{"app":"snag","schemaVersion":3}'],
    ['data that is null', '{"app":"snag","schemaVersion":3,"data":null}'],
    ['a string schema version', '{"app":"snag","schemaVersion":"3","data":{}}'],
    [
      'a fractional schema version',
      '{"app":"snag","schemaVersion":2.5,"data":{}}',
    ],
    ['truncated JSON', '{"app":"snag","schemaVersion":3,"data":{"lists":['],
  ])('%s', (_name, text) => {
    expect(() => parseImport(text, TODAY)).not.toThrow()
    expect(rejection(text)).toBeTruthy()
  })

  it('an unsupported future schema version says to update the app', () => {
    const file = envelopeOf(richData())
    file.schemaVersion = 99
    expect(rejection(JSON.stringify(file))).toMatch(/newer version of Snag/)
  })

  it('a file one byte over the limit', () => {
    expect(rejection('x'.repeat(MAX_IMPORT_BYTES + 1))).toMatch(/too large/)
  })
})
