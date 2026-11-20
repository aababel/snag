import { act, fireEvent, render, waitFor, within } from '@testing-library/react'
import { createAppStore } from '../app/appStore'
import { StorageProvider } from '../app/StorageContext'
import { createMemoryAdapter } from '../shared/storage'
import { DataProvider, useData } from './DataProvider'
import { addList } from './mutations'

/** Lists the list names and offers a button that adds one. */
function Probe({ name }: { name: string }) {
  const { data, commit } = useData()
  return (
    <div>
      <ul aria-label="lists">
        {data.lists.map((l) => (
          <li key={l.id}>{l.name}</li>
        ))}
      </ul>
      <button onClick={() => void commit(addList({ name }))}>Add {name}</button>
    </div>
  )
}

/** Two "tabs": separate providers and stores over one shared storage. */
async function twoTabs() {
  const adapter = createMemoryAdapter()
  const mount = (name: string) => {
    const view = render(
      <StorageProvider store={createAppStore(adapter)}>
        <DataProvider>
          <Probe name={name} />
        </DataProvider>
      </StorageProvider>,
    )
    return within(view.container)
  }
  const a = mount('From A')
  const b = mount('From B')
  await a.findByRole('list', { name: 'lists' })
  await b.findByRole('list', { name: 'lists' })
  return { a, b }
}

const names = (tab: ReturnType<typeof within>) =>
  tab.getAllByRole('listitem').map((li: HTMLElement) => li.textContent)

describe('two tabs on one storage', () => {
  it('keeps both changes when the second tab has a stale snapshot', async () => {
    const { a, b } = await twoTabs()

    fireEvent.click(a.getByRole('button', { name: 'Add From A' }))
    await a.findByText('From A')
    // Tab B has not been told; its screen is stale. Its change must still be
    // applied on top of what A saved, not on top of its old snapshot.
    expect(b.queryByText('From A')).not.toBeInTheDocument()
    fireEvent.click(b.getByRole('button', { name: 'Add From B' }))
    await b.findByText('From B')

    expect(names(b)).toEqual(
      expect.arrayContaining(['Christmas 2026', 'From A', 'From B']),
    )
  })

  it('reloads when another tab changes storage', async () => {
    const { a, b } = await twoTabs()
    fireEvent.click(a.getByRole('button', { name: 'Add From A' }))
    await a.findByText('From A')

    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'snag:data' }))
    })
    expect(await b.findByText('From A')).toBeInTheDocument()
  })

  it('ignores storage events for other keys', async () => {
    const { a, b } = await twoTabs()
    fireEvent.click(a.getByRole('button', { name: 'Add From A' }))
    await a.findByText('From A')

    await act(async () => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'other' }))
    })
    expect(b.queryByText('From A')).not.toBeInTheDocument()
  })

  it('refreshes when the tab becomes visible or gains focus', async () => {
    const { a, b } = await twoTabs()
    fireEvent.click(a.getByRole('button', { name: 'Add From A' }))
    await a.findByText('From A')

    await act(async () => {
      document.dispatchEvent(new Event('visibilitychange'))
    })
    expect(await b.findByText('From A')).toBeInTheDocument()

    fireEvent.click(a.getByRole('button', { name: 'Add From A' }))
    await waitFor(() => expect(a.getAllByText('From A')).toHaveLength(2))
    await act(async () => {
      window.dispatchEvent(new Event('focus'))
    })
    await waitFor(() => expect(b.getAllByText('From A')).toHaveLength(2))
    expect(names(b).filter((n: string | null) => n === 'From A')).toHaveLength(
      2,
    )
  })
})
