import { createSeedData } from '../../domain'
import { fixedClock } from '../../shared/test/factories'
import {
  createExport,
  describeData,
  exportFilename,
  MAX_IMPORT_BYTES,
  parseImport,
} from './backup'

const NOW = '2026-11-19T12:00:00.000Z'
const seed = () => createSeedData(fixedClock)

describe('export and import round trip', () => {
  it('restores exactly what was exported', () => {
    const data = seed()
    const result = parseImport(createExport(data, NOW))
    expect(result).toEqual({ ok: true, value: { data, exportedAt: NOW } })
  })

  it('writes a labelled, versioned file', () => {
    const file = JSON.parse(createExport(seed(), NOW)) as Record<
      string,
      unknown
    >
    expect(file).toMatchObject({
      app: 'snag',
      schemaVersion: 1,
      exportedAt: NOW,
    })
    expect(exportFilename('2026-11-19')).toBe('snag-backup-2026-11-19.json')
  })

  it('round-trips an empty dataset', () => {
    const empty = { ...seed(), lists: [], products: [], purchases: [] }
    expect(parseImport(createExport(empty, NOW)).ok).toBe(true)
  })
})

describe('parseImport rejects bad files with a reason and without throwing', () => {
  function reason(text: string): string {
    const result = parseImport(text)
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
    expect(reason(JSON.stringify({ ...file, schemaVersion: 2 }))).toMatch(
      /newer version/,
    )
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
    const result = parseImport(file)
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
      '1 list, 7 items, 0 prices, 1 purchase, 0 tasks',
    )
  })
})
