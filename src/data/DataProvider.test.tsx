import { fireEvent, screen, waitFor } from '@testing-library/react'
import { createMemoryAdapter, type StorageAdapter } from '../shared/storage'
import { renderApp } from '../shared/test/renderApp'

const DATA_KEY = 'snag:data'
const BACKUP_KEY = 'snag:data.backup'

async function withStored(raw: string) {
  const adapter = createMemoryAdapter()
  await adapter.set(DATA_KEY, raw)
  return adapter
}

describe('load errors', () => {
  it('never offers to replace data saved by a newer version', async () => {
    const raw = JSON.stringify({ schemaVersion: 99, data: { future: true } })
    const adapter = await withStored(raw)
    renderApp('/', adapter)

    expect(await screen.findByRole('alert')).toHaveTextContent(/newer version/i)
    expect(
      screen.queryByRole('button', { name: /start over/i }),
    ).not.toBeInTheDocument()
    expect(adapter.entries.get(DATA_KEY)).toBe(raw)
  })

  it('keeps a backup of the unreadable value before it is replaced', async () => {
    const raw = JSON.stringify({ schemaVersion: 1, data: { lists: 'nope' } })
    const adapter = await withStored(raw)
    renderApp('/', adapter)

    await screen.findByRole('alert')
    fireEvent.click(
      screen.getByRole('button', { name: 'Start over with sample data' }),
    )
    expect(screen.getByText(/snag:data\.backup/)).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: 'Replace it' }))

    expect(
      await screen.findByRole('heading', { name: 'Home' }),
    ).toBeInTheDocument()
    expect(adapter.entries.get(BACKUP_KEY)).toBe(raw)
    expect(adapter.entries.get(DATA_KEY)).not.toBe(raw)
  })

  it('does not replace anything when the backup cannot be written', async () => {
    const raw = JSON.stringify({ schemaVersion: 1, data: { lists: 'nope' } })
    const inner = await withStored(raw)
    const adapter: StorageAdapter = {
      ...inner,
      set: async (key, value) =>
        key === BACKUP_KEY
          ? { ok: false, error: { kind: 'quota-exceeded', cause: null } }
          : inner.set(key, value),
    }
    renderApp('/', adapter)

    await screen.findByRole('alert')
    fireEvent.click(
      screen.getByRole('button', { name: 'Start over with sample data' }),
    )
    fireEvent.click(screen.getByRole('button', { name: 'Replace it' }))

    await waitFor(() =>
      expect(screen.getByRole('alert')).toHaveTextContent(/backed up/i),
    )
    expect(inner.entries.get(DATA_KEY)).toBe(raw)
  })
})
