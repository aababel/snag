import { screen, waitFor } from '@testing-library/react'
import { createMemoryAdapter, type StorageAdapter } from '../shared/storage'
import { renderApp } from '../shared/test/renderApp'

/** Records every write attempt so tests can prove nothing was written. */
function spyOn(adapter: StorageAdapter) {
  const writes: string[] = []
  return {
    writes,
    adapter: {
      ...adapter,
      set: async (key: string, value: string) => {
        writes.push(key)
        return adapter.set(key, value)
      },
      remove: async (key: string) => {
        writes.push(`remove:${key}`)
        return adapter.remove(key)
      },
    } satisfies StorageAdapter,
  }
}

describe('storage unavailable at load (for example private mode)', () => {
  it('shows an explicit message, offers no reset, and writes nothing', async () => {
    const unavailable = createMemoryAdapter({
      failWith: { kind: 'unavailable', cause: new Error('denied') },
    })
    const { adapter, writes } = spyOn(unavailable)
    renderApp('/', adapter)

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/storage|private/i)
    expect(
      screen.queryByRole('button', { name: /start over/i }),
    ).not.toBeInTheDocument()
    expect(writes).toEqual([])
  })
})

describe('corrupted saved data at load', () => {
  it.each([
    ['not JSON', '{not json'],
    ['an envelope without a version', '{"data":{}}'],
    ['data of the wrong shape', '{"schemaVersion":3,"data":{"lists":1}}'],
  ])(
    '%s: shows a message and leaves the stored value untouched',
    async (_name, raw) => {
      const memory = createMemoryAdapter()
      await memory.set('snag:data', raw)
      const { adapter, writes } = spyOn(memory)
      renderApp('/', adapter)

      expect(await screen.findByRole('alert')).toBeInTheDocument()
      await waitFor(() => expect(memory.entries.get('snag:data')).toBe(raw))
      expect(writes).toEqual([])
    },
  )
})
