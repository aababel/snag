import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import {
  createSeedData,
  parseSnagData,
  SEED_LIST_ID,
  SEED_PRODUCT_IDS,
} from '../../domain'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'
import { imageFinder } from './linkPreview'

const IMAGE = 'https://cdn.example.com/found.jpg'
const json = (body: unknown) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
  })

/** Every request the app makes to the preview endpoint, with the link it asked about. */
function mockEndpoint(answer: (link: string) => Response | Promise<Response>) {
  const asked: string[] = []
  const fetchMock = vi.fn(async (input: string) => {
    const link =
      new URL(input, 'https://snag.test').searchParams.get('url') ?? ''
    asked.push(link)
    return answer(link)
  })
  vi.stubGlobal('fetch', fetchMock)
  return { asked, fetchMock }
}

async function storedProducts(store: ReturnType<typeof createAppStore>) {
  const read = await store.read('data', (v) => parseSnagData(v))
  if (!read.ok || !read.value) throw new Error('read failed')
  return read.value.products
}

afterEach(() => vi.unstubAllGlobals())

// The finder remembers what it asked this "session"; each test is a new session.
beforeEach(() => {
  imageFinder.reset()
})

describe('automatic images when a list is displayed', () => {
  it('asks once per item with a link and no image, at most two at a time, and saves what it finds', async () => {
    let inFlight = 0
    let peak = 0
    const { asked } = mockEndpoint(async () => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 5))
      inFlight -= 1
      return json({ imageUrl: IMAGE })
    })
    const { store } = renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })

    await waitFor(async () => {
      const products = await storedProducts(store)
      expect(products.filter((p) => p.imageUrl === IMAGE)).toHaveLength(5)
    })
    expect(asked).toHaveLength(5) // the five seeded links; the backpack and hoodie have none
    expect(new Set(asked).size).toBe(5)
    expect(peak).toBeLessThanOrEqual(2)
  })

  it('never overwrites an image the owner entered, and does not ask for that item', async () => {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...seed,
      products: seed.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg
          ? { ...p, imageUrl: 'https://mine.example.com/ugg.jpg' }
          : p,
      ),
    })
    const { asked } = mockEndpoint(() => json({ imageUrl: IMAGE }))
    const { store } = renderApp(`/lists/${SEED_LIST_ID}`, adapter)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    await waitFor(() => expect(asked).toHaveLength(4))
    await waitFor(async () => {
      const products = await storedProducts(store)
      expect(
        products.find((p) => p.id === SEED_PRODUCT_IDS.ugg)?.imageUrl,
      ).toBe('https://mine.example.com/ugg.jpg')
      expect(products.filter((p) => p.imageUrl === IMAGE)).toHaveLength(4)
    })
  })

  it('fails quietly: no message, no change, letter tile kept, when the endpoint is unavailable', async () => {
    mockEndpoint(
      () =>
        new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    )
    const { store } = renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    await waitFor(() => expect(vi.mocked(fetch)).toHaveBeenCalledTimes(5))
    expect(screen.queryByRole('alert')).toBeNull()
    expect(
      (await storedProducts(store)).every((p) => p.imageUrl === undefined),
    ).toBe(true)
    expect(screen.getAllByText('U').length).toBeGreaterThan(0) // the UGG monogram tile
  })

  it('does not ask again when you come back to the list in the same session', async () => {
    const { fetchMock } = mockEndpoint(() =>
      json({ imageUrl: null, reason: 'no' }),
    )
    const first = renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(5))
    first.unmount()
    renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    await new Promise((r) => setTimeout(r, 20))
    expect(fetchMock).toHaveBeenCalledTimes(5)
  })
})

describe('automatic image on an item page', () => {
  it('finds the image for the one item displayed', async () => {
    const { asked } = mockEndpoint(() => json({ imageUrl: IMAGE }))
    const { store } = renderApp(
      `/lists/${SEED_LIST_ID}/products/${SEED_PRODUCT_IDS.jeans}`,
    )
    await screen.findByRole('heading', { name: 'Revice TLC Jeans', level: 1 })
    await waitFor(async () => {
      const jeans = (await storedProducts(store)).find(
        (p) => p.id === SEED_PRODUCT_IDS.jeans,
      )
      expect(jeans?.imageUrl).toBe(IMAGE)
    })
    expect(asked).toHaveLength(1)
    expect(asked[0]).toContain('revicedenim.com')
  })
})

describe('adding or changing the link on the item form', () => {
  it('looks for the image after saving a new item with a link, and not when it has an image', async () => {
    const { asked } = mockEndpoint(() => json({ imageUrl: IMAGE }))
    const { store } = renderApp(`/lists/${SEED_LIST_ID}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Scarf' },
    })
    fireEvent.change(screen.getByLabelText('Product link'), {
      target: { value: 'https://shop.example.com/scarf' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Add item' }))
    await screen.findByRole('heading', { name: 'Scarf', level: 1 })
    await waitFor(async () => {
      const scarf = (await storedProducts(store)).find(
        (p) => p.name === 'Scarf',
      )
      expect(scarf?.imageUrl).toBe(IMAGE)
    })
    expect(asked).toContain('https://shop.example.com/scarf')
  })
})

describe('the Find image button on the item form', () => {
  async function openForm() {
    renderApp(`/lists/${SEED_LIST_ID}/products/new`)
    await screen.findByRole('heading', { name: 'Add an item' })
    fireEvent.change(screen.getByLabelText('Name'), {
      target: { value: 'Scarf' },
    })
  }

  it('fills the image field when it finds one, and says so politely', async () => {
    mockEndpoint(() => json({ imageUrl: IMAGE }))
    await openForm()
    fireEvent.change(screen.getByLabelText('Product link'), {
      target: { value: 'https://shop.example.com/scarf' },
    })
    const button = screen.getByRole('button', { name: 'Find image' })
    button.focus()
    fireEvent.click(button)
    await waitFor(() =>
      expect(screen.getByLabelText('Image link')).toHaveValue(IMAGE),
    )
    expect(screen.getByRole('status')).toHaveTextContent('Found an image.')
    // Focus stays on the button so a keyboard user keeps their place.
    expect(screen.getByRole('button', { name: 'Find image' })).toHaveFocus()
  })

  it('shows a calm message when nothing is found, and keeps manual entry working', async () => {
    mockEndpoint(() =>
      json({ imageUrl: null, reason: 'The store blocked the request.' }),
    )
    await openForm()
    fireEvent.change(screen.getByLabelText('Product link'), {
      target: { value: 'https://shop.example.com/scarf' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Find image' }))
    expect(
      await screen.findByText(
        "Couldn't find an image for this link. Some stores block this. You can paste an image address instead.",
      ),
    ).toBeInTheDocument()
    fireEvent.change(screen.getByLabelText('Image link'), {
      target: { value: 'https://mine.example.com/a.jpg' },
    })
    expect(screen.getByLabelText('Image link')).toHaveValue(
      'https://mine.example.com/a.jpg',
    )
  })

  it('shows the same calm message when the endpoint is unavailable', async () => {
    mockEndpoint(
      () =>
        new Response('<html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    )
    await openForm()
    fireEvent.change(screen.getByLabelText('Product link'), {
      target: { value: 'https://shop.example.com/scarf' },
    })
    fireEvent.click(screen.getByRole('button', { name: 'Find image' }))
    expect(
      await screen.findByText(/Couldn't find an image for this link/),
    ).toBeInTheDocument()
  })

  it('asks for a link first, without making a request', async () => {
    const { fetchMock } = mockEndpoint(() => json({ imageUrl: IMAGE }))
    await openForm()
    fireEvent.click(screen.getByRole('button', { name: 'Find image' }))
    expect(
      await screen.findByText(/Add a product link first/),
    ).toBeInTheDocument()
    expect(fetchMock).not.toHaveBeenCalled()
  })

  it('is hidden once there is an image, so it can never overwrite one you typed', async () => {
    mockEndpoint(() => json({ imageUrl: IMAGE }))
    await openForm()
    fireEvent.change(screen.getByLabelText('Image link'), {
      target: { value: 'https://mine.example.com/a.jpg' },
    })
    expect(screen.queryByRole('button', { name: 'Find image' })).toBeNull()
  })
})

describe('showing the image', () => {
  it('uses the product name as alt text, lazy loading, no referrer, and falls back to the letter tile', async () => {
    const adapter = createMemoryAdapter()
    const seed = createSeedData(fixedClock)
    await createAppStore(adapter).write('data', {
      ...seed,
      products: seed.products.map((p) =>
        p.id === SEED_PRODUCT_IDS.ugg
          ? { ...p, imageUrl: 'https://cdn.example.com/ugg.jpg' }
          : p,
      ),
    })
    mockEndpoint(() => json({ imageUrl: null }))
    renderApp(`/lists/${SEED_LIST_ID}`, adapter)
    const img = await screen.findByAltText('UGG Classic Ultra Mini Platform')
    expect(img).toHaveAttribute('loading', 'lazy')
    expect(img).toHaveAttribute('referrerpolicy', 'no-referrer')
    expect(img.className).toMatch(/aspect-square/)
    expect(img.className).toMatch(/object-cover/)

    fireEvent.error(img)
    expect(screen.queryByAltText('UGG Classic Ultra Mini Platform')).toBeNull()
    const card = screen.getByRole('link', {
      name: /^UGG Classic Ultra Mini Platform/,
    })
    expect(within(card).getByText('U')).toBeInTheDocument()
  })
})
