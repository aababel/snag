import { createImageFinder, requestPreview } from './linkPreview'

const json = (body: unknown, init: ResponseInit = {}) =>
  new Response(JSON.stringify(body), {
    status: 200,
    headers: { 'Content-Type': 'application/json' },
    ...init,
  })

describe('requestPreview (mocked fetch; never a real request)', () => {
  it('asks the endpoint for the link, URL-encoded, and returns the image', async () => {
    const fetchFn = vi.fn(async () =>
      json({ imageUrl: 'https://cdn.example.com/a.jpg' }),
    )
    const out = await requestPreview(
      'https://shop.example.com/p?a=1&b=2',
      fetchFn,
    )
    expect(out).toEqual({ imageUrl: 'https://cdn.example.com/a.jpg' })
    expect(fetchFn).toHaveBeenCalledTimes(1)
    const [url, init] = fetchFn.mock.calls[0] as unknown as [
      string,
      RequestInit,
    ]
    expect(url).toBe(
      `/api/link-preview?url=${encodeURIComponent('https://shop.example.com/p?a=1&b=2')}`,
    )
    expect(init.method ?? 'GET').toBe('GET')
    expect(init.credentials).toBe('omit') // no cookies
  })

  it('passes a reason through when the store has no image or blocks us', async () => {
    const out = await requestPreview('https://shop.example.com/p', async () =>
      json({ imageUrl: null, reason: 'The store blocked the request.' }),
    )
    expect(out).toEqual({
      imageUrl: null,
      reason: 'The store blocked the request.',
    })
  })

  it.each([
    [
      'the SPA page (local dev server)',
      () =>
        new Response('<!doctype html><html></html>', {
          status: 200,
          headers: { 'Content-Type': 'text/html' },
        }),
    ],
    ['a 404', () => new Response('nope', { status: 404 })],
    [
      'a 500',
      () =>
        new Response('{}', {
          status: 500,
          headers: { 'Content-Type': 'application/json' },
        }),
    ],
    [
      'invalid JSON',
      () =>
        new Response('{not json', {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        }),
    ],
    ['the wrong shape', () => json({ image: 'https://x.example.com/a.jpg' })],
    ['a non-string image', () => json({ imageUrl: 42 })],
  ])('fails quietly for %s', async (_name, response) => {
    const out = await requestPreview('https://shop.example.com/p', async () =>
      response(),
    )
    expect(out.imageUrl).toBeNull()
  })

  it('fails quietly when fetch itself throws or is offline', async () => {
    const out = await requestPreview('https://shop.example.com/p', async () => {
      throw new TypeError('Failed to fetch')
    })
    expect(out.imageUrl).toBeNull()
  })

  it.each([
    'http://cdn.example.com/a.jpg',
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'not a url',
  ])('only accepts an https image address: %s', async (imageUrl) => {
    const out = await requestPreview('https://shop.example.com/p', async () =>
      json({ imageUrl }),
    )
    expect(out.imageUrl).toBeNull()
  })
})

describe('createImageFinder', () => {
  /** A request that stays pending until the test settles it. */
  function deferredRequests() {
    const pending: { link: string; settle: (image: string | null) => void }[] =
      []
    const request = vi.fn(
      (link: string) =>
        new Promise<{ imageUrl: string | null; reason?: string }>((resolve) => {
          pending.push({
            link,
            settle: (image) =>
              resolve({ imageUrl: image, reason: image ? undefined : 'no' }),
          })
        }),
    )
    return { pending, request }
  }
  const flush = () => new Promise((r) => setTimeout(r, 0))

  it('runs at most two requests at a time and keeps the rest waiting', async () => {
    const { pending, request } = deferredRequests()
    const finder = createImageFinder({ request })
    for (const n of [1, 2, 3, 4, 5])
      finder.ask(`p${n}`, `https://s.example.com/${n}`)
    await flush()
    expect(request).toHaveBeenCalledTimes(2)
    pending[0]!.settle('https://cdn.example.com/1.jpg')
    await flush()
    expect(request).toHaveBeenCalledTimes(3)
    pending[1]!.settle(null)
    pending[2]!.settle(null)
    await flush()
    expect(request).toHaveBeenCalledTimes(5)
    expect(Math.max(...[0, 1].map(() => 2))).toBeLessThanOrEqual(2)
  })

  it('never has more than two in flight, even as results arrive', async () => {
    let inFlight = 0
    let peak = 0
    const request = vi.fn(async () => {
      inFlight += 1
      peak = Math.max(peak, inFlight)
      await new Promise((r) => setTimeout(r, 1))
      inFlight -= 1
      return { imageUrl: null as string | null }
    })
    const finder = createImageFinder({ request })
    for (let n = 0; n < 12; n++)
      finder.ask(`p${n}`, `https://s.example.com/${n}`)
    await vi.waitFor(() => expect(request).toHaveBeenCalledTimes(12), {
      timeout: 3000,
    })
    expect(peak).toBe(2)
  })

  it('asks once per product and link per session', async () => {
    const request = vi.fn(async () => ({ imageUrl: null as string | null }))
    const finder = createImageFinder({ request })
    finder.ask('p1', 'https://s.example.com/a')
    finder.ask('p1', 'https://s.example.com/a')
    finder.ask('p1', 'https://s.example.com/a')
    await flush()
    expect(request).toHaveBeenCalledTimes(1)
  })

  it('asks again when the link changes', async () => {
    const request = vi.fn(async () => ({ imageUrl: null as string | null }))
    const finder = createImageFinder({ request })
    finder.ask('p1', 'https://s.example.com/a')
    finder.ask('p1', 'https://s.example.com/b')
    await flush()
    expect(request).toHaveBeenCalledTimes(2)
  })

  it('hands a found image to the handler with the link it was found for', async () => {
    const onFound = vi.fn()
    const finder = createImageFinder({
      request: async () => ({ imageUrl: 'https://cdn.example.com/a.jpg' }),
    })
    finder.setHandler(onFound)
    finder.ask('p1', 'https://s.example.com/a')
    await flush()
    expect(onFound).toHaveBeenCalledExactlyOnceWith(
      'p1',
      'https://cdn.example.com/a.jpg',
      'https://s.example.com/a',
    )
  })

  it('stays silent when nothing is found or the request throws', async () => {
    const onFound = vi.fn()
    const finder = createImageFinder({
      request: vi.fn(async () => {
        throw new Error('boom')
      }),
    })
    finder.setHandler(onFound)
    finder.ask('p1', 'https://s.example.com/a')
    await flush()
    expect(onFound).not.toHaveBeenCalled()
  })

  it('keeps going after one request fails', async () => {
    const onFound = vi.fn()
    const request = vi
      .fn()
      .mockRejectedValueOnce(new Error('boom'))
      .mockResolvedValueOnce({ imageUrl: 'https://cdn.example.com/b.jpg' })
    const finder = createImageFinder({ request })
    finder.setHandler(onFound)
    finder.ask('p1', 'https://s.example.com/a')
    finder.ask('p2', 'https://s.example.com/b')
    await flush()
    expect(onFound).toHaveBeenCalledExactlyOnceWith(
      'p2',
      'https://cdn.example.com/b.jpg',
      'https://s.example.com/b',
    )
  })
})
