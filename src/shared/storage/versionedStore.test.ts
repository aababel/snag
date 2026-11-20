import { describe, expect, it } from 'vitest'
import { createMemoryAdapter } from './memoryAdapter'
import { err, ok } from './result'
import type { Validator } from './types'
import { createVersionedStore } from './versionedStore'

type Counter = { count: number }

const validateCounter: Validator<Counter> = (input) => {
  if (
    typeof input === 'object' &&
    input !== null &&
    typeof (input as { count?: unknown }).count === 'number'
  ) {
    return ok({ count: (input as { count: number }).count })
  }
  return err('expected { count: number }')
}

const raw = (version: number, data: unknown) =>
  JSON.stringify({ schemaVersion: version, data })

describe('createVersionedStore', () => {
  it('round-trips a value under a snag:-prefixed key with an envelope', async () => {
    const adapter = createMemoryAdapter()
    const store = createVersionedStore({ adapter, schemaVersion: 1 })

    expect(await store.write('counter', { count: 3 })).toEqual(ok(undefined))
    expect(JSON.parse(adapter.entries.get('snag:counter') ?? 'null')).toEqual({
      schemaVersion: 1,
      data: { count: 3 },
    })
    expect(await store.read('counter', validateCounter)).toEqual(
      ok({ count: 3 }),
    )
  })

  it('returns null for a missing key', async () => {
    const store = createVersionedStore({
      adapter: createMemoryAdapter(),
      schemaVersion: 1,
    })
    expect(await store.read('nope', validateCounter)).toEqual(ok(null))
  })

  it('removes a value', async () => {
    const adapter = createMemoryAdapter()
    const store = createVersionedStore({ adapter, schemaVersion: 1 })
    await store.write('counter', { count: 1 })
    expect(await store.remove('counter')).toEqual(ok(undefined))
    expect(await store.read('counter', validateCounter)).toEqual(ok(null))
  })

  it('reports corrupt JSON', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:counter', '{not json')
    const store = createVersionedStore({ adapter, schemaVersion: 1 })
    expect(await store.read('counter', validateCounter)).toEqual(
      err({ kind: 'corrupt-json', key: 'counter' }),
    )
  })

  it.each([
    ['a bare value', '42'],
    ['null', 'null'],
    ['a missing data field', JSON.stringify({ schemaVersion: 1 })],
    ['a non-integer version', raw(1.5, {})],
    ['a version below 1', raw(0, {})],
    ['a non-numeric version', JSON.stringify({ schemaVersion: '1', data: {} })],
  ])('rejects an invalid envelope: %s', async (_label, stored) => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:counter', stored)
    const store = createVersionedStore({ adapter, schemaVersion: 1 })
    expect(await store.read('counter', validateCounter)).toEqual(
      err({ kind: 'invalid-envelope', key: 'counter' }),
    )
  })

  it('reports validation failure with the validator message', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:counter', raw(1, { count: 'three' }))
    const store = createVersionedStore({ adapter, schemaVersion: 1 })
    expect(await store.read('counter', validateCounter)).toEqual(
      err({
        kind: 'validation-failed',
        key: 'counter',
        message: 'expected { count: number }',
      }),
    )
  })

  it('migrates stepwise from an old version and does not write on read', async () => {
    const adapter = createMemoryAdapter()
    const stored = raw(1, { n: 2 })
    await adapter.set('snag:counter', stored)
    const store = createVersionedStore({
      adapter,
      schemaVersion: 3,
      migrations: {
        1: (data) => ({ count: (data as { n: number }).n }), // 1 -> 2
        2: (data) => ({ count: (data as Counter).count * 10 }), // 2 -> 3
      },
    })

    expect(await store.read('counter', validateCounter)).toEqual(
      ok({ count: 20 }),
    )
    expect(adapter.entries.get('snag:counter')).toBe(stored)
  })

  it('validates migrated data, not the raw stored data', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:counter', raw(1, { count: 5 }))
    const store = createVersionedStore({
      adapter,
      schemaVersion: 2,
      migrations: { 1: () => ({ count: 'broken' }) },
    })
    const result = await store.read('counter', validateCounter)
    expect(result.ok).toBe(false)
    if (!result.ok) expect(result.error.kind).toBe('validation-failed')
  })

  it('reports migration failure when a migration throws', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:counter', raw(1, { count: 1 }))
    const store = createVersionedStore({
      adapter,
      schemaVersion: 2,
      migrations: {
        1: () => {
          throw new Error('boom')
        },
      },
    })
    expect(await store.read('counter', validateCounter)).toEqual(
      err({
        kind: 'migration-failed',
        key: 'counter',
        fromVersion: 1,
        message: 'boom',
      }),
    )
  })

  it('rejects data from a newer schema version', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:counter', raw(5, { count: 1 }))
    const store = createVersionedStore({ adapter, schemaVersion: 2 })
    expect(await store.read('counter', validateCounter)).toEqual(
      err({
        kind: 'unsupported-version',
        key: 'counter',
        found: 5,
        current: 2,
      }),
    )
  })

  it('rejects an older version that has no migration path', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:counter', raw(1, { count: 1 }))
    const store = createVersionedStore({ adapter, schemaVersion: 2 })
    expect(await store.read('counter', validateCounter)).toEqual(
      err({
        kind: 'unsupported-version',
        key: 'counter',
        found: 1,
        current: 2,
      }),
    )
  })

  it('surfaces quota-exceeded from the adapter on write', async () => {
    const cause = new Error('full')
    const store = createVersionedStore({
      adapter: createMemoryAdapter({
        failWith: { kind: 'quota-exceeded', cause },
      }),
      schemaVersion: 1,
    })
    expect(await store.write('counter', { count: 1 })).toEqual(
      err({ kind: 'quota-exceeded', cause }),
    )
  })

  it('surfaces storage-unavailable from the adapter on read', async () => {
    const cause = new Error('blocked')
    const store = createVersionedStore({
      adapter: createMemoryAdapter({
        failWith: { kind: 'unavailable', cause },
      }),
      schemaVersion: 1,
    })
    expect(await store.read('counter', validateCounter)).toEqual(
      err({ kind: 'unavailable', cause }),
    )
  })

  it('reports values that cannot be serialized', async () => {
    const store = createVersionedStore({
      adapter: createMemoryAdapter(),
      schemaVersion: 1,
    })
    const circular: Record<string, unknown> = {}
    circular.self = circular

    const circularResult = await store.write('c', circular)
    expect(circularResult.ok).toBe(false)
    if (!circularResult.ok) {
      expect(circularResult.error.kind).toBe('serialization-failed')
    }

    const undefinedResult = await store.write('u', undefined)
    expect(undefinedResult.ok).toBe(false)
    if (!undefinedResult.ok) {
      expect(undefinedResult.error.kind).toBe('serialization-failed')
    }
  })

  it('rejects an invalid schemaVersion at construction', () => {
    const adapter = createMemoryAdapter()
    expect(() => createVersionedStore({ adapter, schemaVersion: 0 })).toThrow(
      RangeError,
    )
  })
})

describe('copyRaw', () => {
  it('copies the stored string byte for byte, even when it is unreadable', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:a', '{not json')
    const store = createVersionedStore({ adapter, schemaVersion: 1 })
    expect(await store.copyRaw('a', 'a.backup')).toEqual({
      ok: true,
      value: true,
    })
    expect(adapter.entries.get('snag:a.backup')).toBe('{not json')
  })

  it('reports false when there is nothing to copy', async () => {
    const store = createVersionedStore({
      adapter: createMemoryAdapter(),
      schemaVersion: 1,
    })
    expect(await store.copyRaw('a', 'b')).toEqual({ ok: true, value: false })
  })
})
