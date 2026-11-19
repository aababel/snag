import { afterEach, describe, expect, it } from 'vitest'
import { createLocalStorageAdapter } from './localStorageAdapter'
import { err, ok } from './result'
import { createVersionedStore } from './versionedStore'

afterEach(() => window.localStorage.clear())

describe('createLocalStorageAdapter', () => {
  it('reads, writes, and removes via window.localStorage', async () => {
    const adapter = createLocalStorageAdapter()

    expect(await adapter.get('k')).toEqual(ok(null))
    expect(await adapter.set('k', 'v')).toEqual(ok(undefined))
    expect(window.localStorage.getItem('k')).toBe('v')
    expect(await adapter.get('k')).toEqual(ok('v'))
    expect(await adapter.remove('k')).toEqual(ok(undefined))
    expect(await adapter.get('k')).toEqual(ok(null))
  })

  it('maps QuotaExceededError on set to quota-exceeded', async () => {
    const quota = new DOMException('full', 'QuotaExceededError')
    const adapter = createLocalStorageAdapter(
      () =>
        ({
          setItem: () => {
            throw quota
          },
        }) as unknown as Storage,
    )
    expect(await adapter.set('k', 'v')).toEqual(
      err({ kind: 'quota-exceeded', cause: quota }),
    )
  })

  it('maps legacy Firefox quota errors to quota-exceeded', async () => {
    const quota = new DOMException('full', 'NS_ERROR_DOM_QUOTA_REACHED')
    const adapter = createLocalStorageAdapter(
      () =>
        ({
          setItem: () => {
            throw quota
          },
        }) as unknown as Storage,
    )
    const result = await adapter.set('k', 'v')
    expect(result.ok === false && result.error.kind).toBe('quota-exceeded')
  })

  it('reports unavailable when accessing localStorage itself throws (private mode)', async () => {
    const denied = new DOMException('denied', 'SecurityError')
    const adapter = createLocalStorageAdapter(() => {
      throw denied
    })
    const unavailable = err({ kind: 'unavailable', cause: denied })

    expect(await adapter.get('k')).toEqual(unavailable)
    expect(await adapter.set('k', 'v')).toEqual(unavailable)
    expect(await adapter.remove('k')).toEqual(unavailable)
  })

  it('reports other storage errors as unavailable, not quota', async () => {
    const adapter = createLocalStorageAdapter(
      () =>
        ({
          setItem: () => {
            throw new Error('other')
          },
        }) as unknown as Storage,
    )
    const result = await adapter.set('k', 'v')
    expect(result.ok === false && result.error.kind).toBe('unavailable')
  })

  it('works end to end under a versioned store', async () => {
    const store = createVersionedStore({
      adapter: createLocalStorageAdapter(),
      schemaVersion: 1,
    })
    await store.write('settings', { theme: 'dark' })

    expect(window.localStorage.getItem('snag:settings')).toBe(
      '{"schemaVersion":1,"data":{"theme":"dark"}}',
    )
    expect(await store.read('settings', (v) => ok(v))).toEqual(
      ok({ theme: 'dark' }),
    )
  })
})
