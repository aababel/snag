import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import { DATA_KEY } from '../../data/DataProvider'
import { createSeedData, SEED_LIST_ID, SEED_PRODUCT_IDS } from '../../domain'
import {
  createMemoryAdapter,
  err,
  type StorageAdapter,
} from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'

const productPath = (id: string) => `/lists/${SEED_LIST_ID}/products/${id}`

function type(label: string, value: string) {
  fireEvent.change(screen.getByLabelText(label), { target: { value } })
}

describe('first run', () => {
  it('seeds Christmas 2026 and persists it', async () => {
    const { store } = renderApp('/lists')
    expect(await screen.findByText('Christmas 2026')).toBeInTheDocument()
    expect(screen.getByText('5 to buy, 2 bought')).toBeInTheDocument()
    expect(screen.getByText(/\$403\.00/)).toBeInTheDocument()
    const stored = await store.read(DATA_KEY, (v) => ({
      ok: true as const,
      value: v,
    }))
    expect(stored.ok && stored.value).toBeTruthy()
  })
})

describe('list detail', () => {
  it('shows the seven seeded products grouped by status', async () => {
    renderApp(`/lists/${SEED_LIST_ID}`)
    expect(
      await screen.findByRole('heading', { name: 'Still to buy' }),
    ).toBeInTheDocument()
    expect(screen.getByRole('heading', { name: 'Bought' })).toBeInTheDocument()
    expect(screen.getByText('Supreme Fleece Backpack')).toBeInTheDocument()
    // Nothing has been observed yet, so unpurchased items are Unknown.
    expect(screen.getAllByText('Unknown')).toHaveLength(5)
    expect(screen.getAllByText('Purchased')).toHaveLength(2) // backpack and hoodie
  })

  it('explains a missing list instead of crashing', async () => {
    renderApp('/lists/list_nope')
    expect(
      await screen.findByText("We can't find that list"),
    ).toBeInTheDocument()
  })
})

describe('adding an item and a price', () => {
  it('moves an item from Unknown to Buy now when a low price is recorded', async () => {
    renderApp(`/lists/${SEED_LIST_ID}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    type('Name', 'Test boots')
    type('Reference price', '200')
    type('Buy target', '150')
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))

    expect(
      await screen.findByRole('heading', { name: 'Test boots', level: 1 }),
    ).toBeInTheDocument()
    expect(screen.getByText('Unknown')).toBeInTheDocument()

    type('Price you saw', '$140')
    fireEvent.click(screen.getByRole('button', { name: 'Save price' }))

    await waitFor(() => expect(screen.getByText('Buy now')).toBeInTheDocument())
    expect(
      screen.getAllByText(/at or below your \$150\.00 target/).length,
    ).toBeGreaterThan(0)
    expect(
      within(screen.getByRole('table')).getByText('$140.00'),
    ).toBeInTheDocument()
  })

  it('shows field errors without saving', async () => {
    renderApp(`/lists/${SEED_LIST_ID}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
    expect(
      await screen.findByText('Give this item a name.'),
    ).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/fix the highlighted/i)
  })

  it('rejects a price in the future', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.ugg))
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    type('Date you saw it', '2999-01-01')
    type('Price you saw', '100')
    fireEvent.click(screen.getByRole('button', { name: 'Save price' }))
    expect(
      await screen.findByText(/only record prices you have already seen/),
    ).toBeInTheDocument()
  })

  it('keeps a price history and charts it', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.ugg))
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    for (const [price, date] of [
      ['160', '2026-11-10'],
      ['150', '2026-11-12'],
    ] as const) {
      type('Price you saw', price)
      type('Date you saw it', date)
      fireEvent.click(screen.getByRole('button', { name: 'Save price' }))
      await waitFor(() =>
        expect(screen.getByRole('status')).toHaveTextContent('Price saved.'),
      )
    }
    expect(screen.getAllByRole('row')).toHaveLength(3) // header + two prices
    expect(
      screen.getByRole('img', { name: /2 prices seen.*Latest \$150\.00/ }),
    ).toBeInTheDocument()
  })
})

describe('deleting', () => {
  it('asks before deleting a list, then shows the empty state', async () => {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...seed,
      products: seed.products.filter((p) => p.status !== 'purchased'),
      purchases: [],
    })
    renderApp(`/lists/${SEED_LIST_ID}`, adapter)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete list' }))
    expect(
      screen.getByText(/Delete "Christmas 2026" and its 5 items\?/),
    ).toBeInTheDocument()
    fireEvent.click(
      screen.getAllByRole('button', { name: 'Delete list' })[0] as HTMLElement,
    )
    expect(await screen.findByText('No lists yet')).toBeInTheDocument()
  })

  it('will not delete a list with purchased items and names them', async () => {
    renderApp(`/lists/${SEED_LIST_ID}`)
    fireEvent.click(await screen.findByRole('button', { name: 'Delete list' }))
    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent(/undo the purchase/i)
    expect(alert).toHaveTextContent('Supreme Fleece Backpack')
    // Still there.
    expect(
      screen.getByRole('heading', { name: 'Christmas 2026', level: 1 }),
    ).toBeInTheDocument()
  })
})

describe('storage problems', () => {
  it('tells the user stored data is unreadable and leaves it untouched', async () => {
    const adapter = createMemoryAdapter()
    await adapter.set('snag:data', '{not json')
    renderApp('/lists', adapter)
    expect(await screen.findByText(/open your data/i)).toBeInTheDocument()
    expect(screen.getByRole('alert')).toHaveTextContent(/damaged/i)
    expect(await adapter.get('snag:data')).toEqual({
      ok: true,
      value: '{not json',
    })
  })

  it('loads previously saved data', async () => {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    const [first] = seed.lists
    if (!first) throw new Error('seed has a list')
    seed.lists[0] = { ...first, name: 'Saved earlier' }
    await adapter.set(
      'snag:data',
      JSON.stringify({ schemaVersion: 1, data: seed }),
    )
    renderApp('/lists', adapter)
    expect(await screen.findByText('Saved earlier')).toBeInTheDocument()
  })

  it('reports a failed save and keeps what is on screen unchanged', async () => {
    const memory = createMemoryAdapter()
    let failSets = false
    const adapter: StorageAdapter = {
      get: memory.get,
      remove: memory.remove,
      set: async (key, value) =>
        failSets
          ? err({ kind: 'quota-exceeded', cause: new Error('full') } as const)
          : memory.set(key, value),
    }
    renderApp(`/lists/${SEED_LIST_ID}/products/new`, adapter)
    await screen.findByRole('heading', { name: 'Add an item' })
    failSets = true
    type('Name', 'Will not save')
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
    expect(await screen.findByRole('alert')).toHaveTextContent(
      /storage is full/i,
    )
    // Still on the form: nothing was added.
    expect(
      screen.getByRole('heading', { name: 'Add an item' }),
    ).toBeInTheDocument()
  })
})
