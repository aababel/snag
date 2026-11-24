import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { createAppStore } from '../../app/appStore'
import {
  createSeedData,
  parseSnagData,
  SEED_LIST_ID,
  SEED_PRODUCT_IDS,
  type PriceObservation,
  type SnagData,
} from '../../domain'
import type { PriceCheckOutcome } from '../../data/mutations'
import { createMemoryAdapter } from '../../shared/storage'
import { fixedClock } from '../../shared/test/factories'
import { renderApp } from '../../shared/test/renderApp'
import { requestPriceCheck } from './priceCheck'
import { createPriceCheckRunner } from './priceCheckRunner'
import { imageFinder } from './linkPreview'
import { priceCheckRunner, timing } from './usePriceChecks'

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json' },
  })

const UGG = SEED_PRODUCT_IDS.ugg
const productPath = (id: string) => `/lists/${SEED_LIST_ID}/products/${id}`
const uggLink = createSeedData(fixedClock).products.find(
  (p) => p.id === UGG,
)!.url!

const found = (over: Record<string, unknown> = {}) => ({
  ok: true,
  checkedUrl: 'https://www.nordstrom.com/s/ugg/7267060',
  price: {
    priceCents: 14499,
    currency: 'USD',
    availability: 'in-stock',
    source: 'json-ld',
    variant: 'not-confirmed',
    ...over,
  },
})
const failure = (kind: string, reason: string) => ({ ok: false, kind, reason })

/** Answers the check endpoint; everything else (images) finds nothing. */
function mockEndpoint(answer: (link: string) => Response | Promise<Response>) {
  const asked: string[] = []
  const fetchMock = vi.fn(async (input: string) => {
    const url = new URL(input, 'https://snag.test')
    if (url.pathname === '/api/check-price') {
      const link = url.searchParams.get('url') ?? ''
      asked.push(link)
      return answer(link)
    }
    return json({ imageUrl: null, reason: 'none' })
  })
  vi.stubGlobal('fetch', fetchMock)
  return { asked, fetchMock }
}

async function stored(store: ReturnType<typeof createAppStore>) {
  const read = await store.read('data', (v) => parseSnagData(v))
  if (!read.ok || !read.value) throw new Error('read failed')
  return read.value
}

async function withData(change: (data: SnagData) => SnagData) {
  const adapter = createMemoryAdapter()
  await createAppStore(adapter).write(
    'data',
    change(createSeedData(fixedClock)),
  )
  return adapter
}

const manual = (cents: number, id = 'observation_m1'): PriceObservation => ({
  id,
  productId: UGG,
  observedCents: cents,
  observedOn: '2026-11-20',
  recordedAt: '2026-11-20T12:00:00.000Z',
  source: 'manual',
  confidence: 'owner-entered',
})

const realSleep = timing.sleep
beforeEach(() => {
  imageFinder.reset()
  priceCheckRunner.reset()
  // No real two second pause between items in tests.
  timing.sleep = async () => {}
  Element.prototype.scrollIntoView = vi.fn()
})
afterEach(() => {
  vi.unstubAllGlobals()
  timing.sleep = realSleep
})

describe('Check price on the product page', () => {
  it('records an automatic price, labelled as unconfirmed, and says so in the verdict', async () => {
    mockEndpoint(() => json(found()))
    const { store } = renderApp(productPath(UGG))
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })

    fireEvent.click(screen.getByRole('button', { name: 'Check price' }))

    expect(await screen.findByText(/Found \$144\.99/)).toBeInTheDocument()
    expect(
      screen.getAllByText(/Auto-checked, variant not confirmed/).length,
    ).toBeGreaterThan(0)
    // The verdict (target $145.00) now rests on the automatic price and says it
    // could not confirm the size or color.
    expect(
      screen.getByText(
        /could not confirm the price applies to your size or color/,
      ),
    ).toBeInTheDocument()
    expect(screen.getByText(/Last checked/)).toBeInTheDocument()

    const data = await stored(store)
    expect(data.observations).toHaveLength(1)
    expect(data.observations[0]).toMatchObject({
      source: 'auto',
      confidence: 'auto-variant-not-confirmed',
      observedCents: 14499,
      checkedUrl: 'https://www.nordstrom.com/s/ugg/7267060',
    })
    expect(data.priceChecks).toHaveLength(1)
    // The item itself is untouched: no stock status copied from the page.
    expect(data.products.find((p) => p.id === UGG)?.availability).toBe(
      'unknown',
    )
    expect(document.body.textContent).not.toMatch(/\blive\b|verified/i)
  })

  it('ignores a second tap while a check is running: one request, one price', async () => {
    let release: (r: Response) => void = () => {}
    const { asked } = mockEndpoint(
      () => new Promise<Response>((resolve) => (release = resolve)),
    )
    const { store } = renderApp(productPath(UGG))
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    const button = screen.getByRole('button', { name: 'Check price' })

    fireEvent.click(button)
    fireEvent.click(button)
    fireEvent.click(button)
    const busy = await screen.findByRole('button', { name: /Checking/ })
    expect(busy).toBeDisabled()
    expect(busy).toHaveAttribute('aria-busy', 'true')

    release(json(found()))
    await screen.findByText(/Found \$144\.99/)
    expect(asked).toHaveLength(1)
    expect((await stored(store)).observations).toHaveLength(1)
    expect(screen.getByRole('button', { name: 'Check price' })).toBeEnabled()
  })

  it('on failure says why in plain words, records nothing as a price, and offers manual entry in one tap', async () => {
    mockEndpoint(() =>
      json(
        failure(
          'blocked',
          'The store blocked the request. Snag does not try to get around that.',
        ),
      ),
    )
    const { store } = renderApp(productPath(UGG))
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Check price' }))

    expect(
      await screen.findByText(/The store blocked the request/),
    ).toBeInTheDocument()
    expect(
      screen.getByText(/does not let automatic checks read its pages/),
    ).toBeInTheDocument()

    fireEvent.click(
      screen.getByRole('button', { name: 'Enter the price yourself' }),
    )
    expect(screen.getByLabelText('Price you saw')).toHaveFocus()

    const data = await stored(store)
    expect(data.observations).toHaveLength(0)
    expect(data.priceChecks).toHaveLength(1)
    expect(data.priceChecks[0]).toMatchObject({
      outcome: 'failed',
      failureKind: 'blocked',
    })
  })

  it('keeps the last good price as the verdict and marks it stale after a failed check', async () => {
    mockEndpoint(() =>
      json(failure('timeout', 'The site took too long to answer.')),
    )
    const adapter = await withData((d) => ({
      ...d,
      observations: [manual(14000)],
    }))
    renderApp(productPath(UGG), adapter)
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    expect(
      screen.getByText(/Last seen at \$140\.00 on Nov 20, 2026, at or below/),
    ).toBeInTheDocument()

    fireEvent.click(screen.getByRole('button', { name: 'Check price' }))

    await waitFor(() =>
      expect(
        screen.getByText(/latest automatic check failed.*last good price/),
      ).toBeInTheDocument(),
    )
    // Still Buy now (not Unknown), with the price intact.
    expect(screen.getAllByText('Buy now').length).toBeGreaterThan(0)
    expect(screen.queryByText('Unknown')).not.toBeInTheDocument()
    expect(screen.getAllByText(/\$140\.00/).length).toBeGreaterThan(0)
  })

  it('still shows a stored failure after a reload, with the manual path', async () => {
    const adapter = await withData((d) => ({
      ...d,
      observations: [manual(16000)],
      priceChecks: [
        {
          id: 'check_f',
          productId: UGG,
          checkedAt: '2026-11-22T18:00:00.000Z',
          url: uggLink,
          outcome: 'failed',
          failureKind: 'blocked',
          reason: 'The store blocked the request.',
        },
      ],
    }))
    renderApp(productPath(UGG), adapter)
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    expect(
      screen.getByText(
        /The last check failed: The store blocked the request\./,
      ),
    ).toBeInTheDocument()
    expect(
      screen.getByRole('button', { name: 'Enter the price yourself' }),
    ).toBeInTheDocument()
    expect(screen.getByText(/Last checked/)).toBeInTheDocument()
  })

  it('keeps manual and automatic prices side by side, each labelled, none lost', async () => {
    mockEndpoint(() => json(found({ priceCents: 15000, variant: 'matched' })))
    const adapter = await withData((d) => ({
      ...d,
      observations: [manual(17495)],
    }))
    renderApp(productPath(UGG), adapter)
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Check price' }))
    await screen.findByText(/Found \$150\.00/)

    const table = screen.getByRole('table')
    const rows = within(table).getAllByRole('row').slice(1)
    expect(rows).toHaveLength(2)
    const text = rows.map((r) => r.textContent ?? '').join('|')
    expect(text).toMatch(/\$174\.95.*Entered by you/)
    expect(text).toMatch(/\$150\.00.*Auto-checked, matched your linked variant/)
  })

  it('without a link, explains and links to the edit form instead of a button', async () => {
    const adapter = await withData((d) => ({
      ...d,
      products: d.products.map((p) =>
        p.id === UGG ? { ...p, url: undefined } : p,
      ),
    }))
    const { fetchMock } = {
      fetchMock: (() => {
        const m = mockEndpoint(() => json(found()))
        return m.fetchMock
      })(),
    }
    renderApp(productPath(UGG), adapter)
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    expect(
      screen.queryByRole('button', { name: 'Check price' }),
    ).not.toBeInTheDocument()
    expect(screen.getByRole('link', { name: 'Add a link' })).toHaveAttribute(
      'href',
      expect.stringContaining('/edit'),
    )
    expect(
      fetchMock.mock.calls.filter((c) => String(c[0]).includes('check-price')),
    ).toHaveLength(0)
  })

  it('does not offer a check for an item already bought', async () => {
    renderApp(productPath(SEED_PRODUCT_IDS.hoodie))
    await screen.findByRole('heading', { name: /MEGA Fit/, level: 1 })
    expect(
      screen.queryByRole('button', { name: 'Check price' }),
    ).not.toBeInTheDocument()
  })

  it('reports a missing endpoint plainly (dev server answers with HTML)', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response('<!doctype html><html></html>', {
            status: 200,
            headers: { 'Content-Type': 'text/html' },
          }),
      ),
    )
    renderApp(productPath(UGG))
    await screen.findByRole('heading', { name: /UGG Classic/, level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Check price' }))
    expect(
      await screen.findByText(/Price checking is not available right now/),
    ).toBeInTheDocument()
  })
})

describe('Check all on a list', () => {
  it('checks every wanted item that has a link, one at a time', async () => {
    let inFlight = 0
    let peak = 0
    const { asked } = mockEndpoint(async () => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 1))
      inFlight -= 1
      return json(found())
    })

    const { store } = renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: 'Check all 5 prices' }))

    await screen.findByText(
      /Checked 5 of 5: 5 prices found, 0 could not be read\./,
    )
    expect(asked).toHaveLength(5)
    expect(new Set(asked).size).toBe(5)
    expect(peak).toBe(1)
    const data = await stored(store)
    expect(data.observations).toHaveLength(5)
    expect(data.observations.every((o) => o.source === 'auto')).toBe(true)
    expect(data.priceChecks).toHaveLength(5)
  })

  it('reports a mix of results and keeps going past an ordinary failure', async () => {
    const { asked } = mockEndpoint((link) =>
      link.includes('sephora')
        ? json(failure('blocked', 'The store blocked the request.'))
        : json(found()),
    )
    renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: /Check all/ }))
    await screen.findByText(
      /Checked 5 of 5: 4 prices found, 1 could not be read\./,
    )
    expect(asked).toHaveLength(5)
  })

  it('stops early when the endpoint says too many checks', async () => {
    const { asked } = mockEndpoint(() =>
      json(failure('rate-limited', 'Too many price checks in a row.'), 429),
    )
    renderApp(`/lists/${SEED_LIST_ID}`)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    fireEvent.click(screen.getByRole('button', { name: /Check all/ }))
    expect(
      await screen.findByText(/Stopped early: Too many price checks/),
    ).toBeInTheDocument()
    expect(asked).toHaveLength(1)
  })

  it('shows no button for a list with nothing to check', async () => {
    const adapter = await withData((d) => ({
      ...d,
      products: d.products.map((p) => ({ ...p, url: undefined })),
    }))
    renderApp(`/lists/${SEED_LIST_ID}`, adapter)
    await screen.findByRole('heading', { name: 'Christmas 2026', level: 1 })
    expect(
      screen.queryByRole('button', { name: /Check all/ }),
    ).not.toBeInTheDocument()
  })
})

describe('requestPriceCheck (untrusted response)', () => {
  const answer = (body: unknown, status = 200, type = 'application/json') =>
    requestPriceCheck('https://shop.example.com/p', async () =>
      status === -1
        ? Promise.reject(new Error('offline'))
        : new Response(typeof body === 'string' ? body : JSON.stringify(body), {
            status,
            headers: { 'Content-Type': type },
          }),
    )

  it('accepts a well-formed success', async () => {
    expect(await answer(found())).toEqual({
      ok: true,
      checkedUrl: 'https://www.nordstrom.com/s/ugg/7267060',
      priceCents: 14499,
      availability: 'in-stock',
      variant: 'not-confirmed',
    })
  })

  it('passes a typed failure through', async () => {
    expect(await answer(failure('robots-disallowed', 'Nope.'), 200)).toEqual({
      ok: false,
      kind: 'robots-disallowed',
      reason: 'Nope.',
    })
    expect(
      await answer(failure('rate-limited', 'Slow down.'), 429),
    ).toMatchObject({ ok: false, kind: 'rate-limited' })
  })

  it.each([
    ['a price of zero', found({ priceCents: 0 })],
    ['a fractional price', found({ priceCents: 10.5 })],
    ['a negative price', found({ priceCents: -100 })],
    ['a string price', found({ priceCents: '68.00' })],
    ['an absurd price', found({ priceCents: 1e15 })],
    ['another currency', found({ currency: 'EUR' })],
    ['an unknown stock word', found({ availability: 'plenty' })],
    ['a made-up variant claim', found({ variant: 'verified' })],
    ['a non-https page', { ...found(), checkedUrl: 'http://shop.example.com' }],
    ['an unknown failure kind', failure('exploded', 'x')],
    ['an empty reason', failure('blocked', ' ')],
    ['junk', { hello: 'world' }],
    ['null', null],
  ])('treats %s as unavailable, never as a price', async (_name, body) => {
    expect(await answer(body)).toMatchObject({ ok: false, kind: 'unavailable' })
  })

  it('never records a success the server flagged as an error status', async () => {
    expect(await answer(found(), 500)).toMatchObject({
      ok: false,
      kind: 'unavailable',
    })
  })

  it('treats a non-JSON answer, malformed JSON and a network error as unavailable', async () => {
    expect(await answer('<html></html>', 200, 'text/html')).toMatchObject({
      ok: false,
      kind: 'unavailable',
    })
    expect(await answer('{oops', 200)).toMatchObject({ kind: 'unavailable' })
    expect(await answer({}, -1)).toMatchObject({ kind: 'unavailable' })
  })
})

describe('the runner on its own', () => {
  const okOutcome: PriceCheckOutcome = {
    ok: true,
    checkedUrl: 'https://shop.example.com/p',
    priceCents: 5000,
    availability: 'unknown',
    variant: 'not-confirmed',
  }
  const product = (id: string) => ({
    id,
    url: `https://shop.example.com/${id}`,
    status: 'wanted' as const,
  })

  it('pauses between items but not after the last, and in order', async () => {
    const calls: string[] = []
    const pauses: number[] = []
    const runner = createPriceCheckRunner({
      request: async (link) => {
        calls.push(link)
        return okOutcome
      },
      sleep: async (ms) => {
        pauses.push(ms)
      },
      pauseMs: 1500,
    })
    await runner.checkAll(
      [product('a'), product('b'), product('c')],
      async () => ({ ok: true, value: null }),
    )
    expect(calls).toEqual([
      'https://shop.example.com/a',
      'https://shop.example.com/b',
      'https://shop.example.com/c',
    ])
    expect(pauses).toEqual([1500, 1500])
    expect(runner.getSnapshot().bulk).toBeNull()
    expect(runner.getSnapshot().bulkSummary).toBe(
      'Checked 3 of 3: 3 prices found, 0 could not be read.',
    )
  })

  it('does not run two Check all at once', async () => {
    let calls = 0
    const runner = createPriceCheckRunner({
      request: async () => {
        calls += 1
        return okOutcome
      },
      sleep: async () => {},
    })
    const record = async () => ({ ok: true as const, value: null })
    await Promise.all([
      runner.checkAll([product('a'), product('b')], record),
      runner.checkAll([product('a'), product('b')], record),
    ])
    expect(calls).toBe(2)
  })

  it('skips items without a link and items not wanted', async () => {
    let calls = 0
    const runner = createPriceCheckRunner({
      request: async () => {
        calls += 1
        return okOutcome
      },
      sleep: async () => {},
    })
    await runner.checkAll(
      [
        { id: 'a', url: undefined, status: 'wanted' },
        { id: 'b', url: 'https://x.example.com/b', status: 'purchased' },
        { id: 'c', url: 'https://x.example.com/c', status: 'skipped' },
      ],
      async () => ({ ok: true, value: null }),
    )
    expect(calls).toBe(0)
    expect(runner.getSnapshot().bulkSummary).toBeNull()
  })

  it('shows a dropped result (the record step refused it) as a failure note', async () => {
    const runner = createPriceCheckRunner({
      request: async () => okOutcome,
      sleep: async () => {},
    })
    await runner.checkOne(product('a'), async () => ({
      ok: false,
      error: 'The link changed while checking, so the result was dropped.',
    }))
    expect(runner.getSnapshot().notes.get('a')).toEqual({
      tone: 'fail',
      text: 'The link changed while checking, so the result was dropped.',
    })
  })

  it('survives a record step that throws, and frees the item for another try', async () => {
    const runner = createPriceCheckRunner({
      request: async () => okOutcome,
      sleep: async () => {},
    })
    await runner.checkOne(product('a'), async () => {
      throw new Error('disk full')
    })
    expect(runner.getSnapshot().running.has('a')).toBe(false)
    expect(runner.getSnapshot().notes.get('a')?.tone).toBe('fail')
  })
})
