// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import { handleLinkPreview } from '../link-preview'
import type { Deps, FetchOnce } from './linkPreview'

const call = (url: string, method = 'GET', deps?: Partial<Deps>) =>
  handleLinkPreview(new Request(url, { method }), {
    resolve: async () => ['93.184.216.34'],
    fetchOnce: vi.fn<FetchOnce>(),
    allowedHosts: null,
    ...deps,
  })

const api = (target?: string) =>
  `https://snag.example/api/link-preview${target === undefined ? '' : `?url=${encodeURIComponent(target)}`}`

describe('GET /api/link-preview', () => {
  it('returns only JSON with the image address, cached for a day', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () => ({
      status: 200,
      contentType: 'text/html',
      location: null,
      body: '<meta property="og:image" content="https://cdn.example.com/a.jpg">',
    }))
    const response = await call(api('https://shop.example.com/p'), 'GET', {
      fetchOnce,
    })
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toMatch(/^application\/json/)
    expect(response.headers.get('cache-control')).toMatch(/max-age=86400/)
    expect(await response.json()).toEqual({
      imageUrl: 'https://cdn.example.com/a.jpg',
    })
  })

  it('answers a store that blocks it with a null image and a reason, cached only briefly', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () => ({
      status: 403,
      contentType: 'text/html',
      location: null,
      body: '',
    }))
    const response = await call(api('https://shop.example.com/p'), 'GET', {
      fetchOnce,
    })
    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({
      imageUrl: null,
      reason: expect.stringMatching(/blocked/i),
    })
    expect(response.headers.get('cache-control')).toMatch(/max-age=300/)
    expect(fetchOnce).toHaveBeenCalledTimes(1) // never retried with other headers
  })

  it.each([
    [undefined],
    [''],
    ['not a url'],
    ['http://shop.example.com/p'],
    ['https://localhost/admin'],
    ['https://127.0.0.1/'],
    ['https://169.254.169.254/latest/meta-data/'],
    ['file:///etc/passwd'],
  ])('rejects %s with 400 JSON and makes no request', async (target) => {
    const fetchOnce = vi.fn<FetchOnce>()
    const resolve = vi.fn(async () => ['93.184.216.34'])
    const response = await call(api(target), 'GET', { fetchOnce, resolve })
    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({
      imageUrl: null,
      reason: expect.any(String),
    })
    expect(fetchOnce).not.toHaveBeenCalled()
    expect(resolve).not.toHaveBeenCalled()
  })

  it('refuses a public-looking name that resolves to a private address', async () => {
    const fetchOnce = vi.fn<FetchOnce>()
    const response = await call(api('https://sneaky.example.com/'), 'GET', {
      fetchOnce,
      resolve: async () => ['10.0.0.7'],
    })
    expect(await response.json()).toEqual({
      imageUrl: null,
      reason: expect.any(String),
    })
    expect(fetchOnce).not.toHaveBeenCalled()
  })

  it('answers other methods with 405 and an Allow header', async () => {
    for (const method of ['POST', 'PUT', 'DELETE']) {
      const response = await handleLinkPreview(
        new Request(api('https://shop.example.com/'), { method }),
        {
          resolve: async () => [],
          fetchOnce: vi.fn<FetchOnce>(),
          allowedHosts: null,
        },
      )
      expect(response.status).toBe(405)
      expect(response.headers.get('allow')).toBe('GET')
    }
  })
})
