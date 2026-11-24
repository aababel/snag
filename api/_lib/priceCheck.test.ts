// @vitest-environment node
import { readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it, vi } from 'vitest'
import { handleCheckPrice } from '../check-price'
import type { FetchOnce, PageResponse } from './linkPreview'
import {
  checkPrice,
  PRICE_USER_AGENT,
  ROBOTS_TOKEN,
  type CheckDeps,
} from './priceCheck'
import { createRateLimiter } from './rateLimit'
import { isAllowedByRobots } from './robots'

const here = dirname(fileURLToPath(import.meta.url))
const fixture = (name: string) =>
  readFileSync(join(here, 'fixtures', name), 'utf8')

const PAGE = 'https://shop.example.com/products/jeans'
const html = (body: string, status = 200): PageResponse => ({
  status,
  contentType: 'text/html; charset=utf-8',
  location: null,
  body,
})
const robots = (body: string, status = 200): PageResponse => ({
  status,
  contentType: 'text/plain',
  location: null,
  body,
})

/** A fake network: robots.txt and pages answered by path; every call recorded. */
function network(
  pages: Record<string, PageResponse>,
  robotsResponse: PageResponse | Error = robots(''),
) {
  const fetchOnce = vi.fn<FetchOnce>(async (url) => {
    if (url.pathname === '/robots.txt') {
      if (robotsResponse instanceof Error) throw robotsResponse
      return robotsResponse
    }
    const page = pages[url.href] ?? pages[url.pathname]
    if (!page) throw new Error(`unexpected request to ${url.href}`)
    return page
  })
  return fetchOnce
}

const deps = (
  fetchOnce: FetchOnce,
  over: Partial<CheckDeps> = {},
): CheckDeps => ({
  resolve: async () => ['93.184.216.34'],
  fetchOnce,
  allowedHosts: null,
  ...over,
})

describe('checkPrice: the happy path', () => {
  it('fetches robots.txt then the page once each, and returns the price', async () => {
    const fetchOnce = network({
      [PAGE]: html(fixture('jsonld-single-offer.html')),
    })
    const result = await checkPrice(PAGE, deps(fetchOnce))
    expect(result).toEqual({
      ok: true,
      checkedUrl: PAGE,
      price: {
        priceCents: 6800,
        currency: 'USD',
        availability: 'in-stock',
        source: 'json-ld',
        variant: 'not-confirmed',
      },
    })
    expect(fetchOnce.mock.calls.map(([u]) => u.pathname)).toEqual([
      '/robots.txt',
      '/products/jeans',
    ])
  })

  it('sends an honest user agent that names the app, on both requests', async () => {
    const fetchOnce = network({
      [PAGE]: html(fixture('jsonld-single-offer.html')),
    })
    await checkPrice(PAGE, deps(fetchOnce))
    for (const call of fetchOnce.mock.calls) {
      expect(call[3]?.userAgent).toBe(PRICE_USER_AGENT)
    }
    expect(PRICE_USER_AGENT).toMatch(/^SnagPriceCheck\/1\.0 /)
    expect(PRICE_USER_AGENT).not.toMatch(/mozilla|chrome|safari|googlebot/i)
  })

  it('caps what it reads', async () => {
    const fetchOnce = network({
      [PAGE]: html(fixture('jsonld-single-offer.html')),
    })
    await checkPrice(PAGE, deps(fetchOnce))
    const [robotsCall, pageCall] = fetchOnce.mock.calls
    expect(robotsCall?.[3]?.maxBytes).toBe(64 * 1024)
    expect(pageCall?.[3]?.maxBytes).toBe(1_500_000)
  })

  it('proves a variant only from the page data, using the linked variant id', async () => {
    const link = `${PAGE}?variant=111`
    const fetchOnce = network({
      [link]: html(fixture('jsonld-variant-offers.html')),
    })
    const result = await checkPrice(link, deps(fetchOnce))
    expect(result).toMatchObject({
      ok: true,
      price: { priceCents: 6800, variant: 'matched' },
    })
  })

  it('judges the variant by the link the owner gave, not where a redirect landed', async () => {
    const link = `${PAGE}?variant=111`
    const fetchOnce = vi.fn<FetchOnce>(async (url) => {
      if (url.pathname === '/robots.txt') return robots('')
      if (url.pathname === '/products/jeans') {
        return {
          status: 301,
          contentType: null,
          location: '/p/jeans',
          body: '',
        }
      }
      return html(fixture('jsonld-variant-offers.html'))
    })
    const result = await checkPrice(link, deps(fetchOnce))
    expect(result).toMatchObject({
      ok: true,
      checkedUrl: 'https://shop.example.com/p/jeans',
      price: { priceCents: 6800, variant: 'matched' },
    })
  })
})

describe('checkPrice: input and SSRF', () => {
  it.each([
    [null],
    [''],
    ['not a url'],
    ['http://shop.example.com/p'],
    ['ftp://shop.example.com/p'],
    ['file:///etc/passwd'],
    ['https://user:pw@shop.example.com/p'],
    ['https://shop.example.com:8443/p'],
    ['https://localhost/p'],
    ['https://127.0.0.1/p'],
    ['https://2130706433/p'],
    ['https://0x7f.1/p'],
    ['https://[::1]/p'],
    ['https://169.254.169.254/latest/meta-data'],
    ['https://metadata.google.internal/'],
    ['https://printer.local/p'],
    ['https://intranet/p'],
  ])('refuses %j without any network call', async (input) => {
    const fetchOnce = network({})
    const result = await checkPrice(input, deps(fetchOnce))
    expect(result).toMatchObject({ ok: false, kind: 'invalid-url' })
    expect(fetchOnce).not.toHaveBeenCalled()
  })

  it.each([
    ['10.0.0.5'],
    ['192.168.1.10'],
    ['172.16.0.1'],
    ['127.0.0.1'],
    ['169.254.169.254'],
    ['::1'],
    ['fe80::1'],
    ['fd00:ec2::254'],
    ['::ffff:10.0.0.1'],
  ])(
    'refuses a public-looking name that resolves to %s (DNS pointing inside)',
    async (address) => {
      const fetchOnce = network({})
      const result = await checkPrice(
        PAGE,
        deps(fetchOnce, { resolve: async () => [address] }),
      )
      expect(result).toMatchObject({ ok: false, kind: 'invalid-url' })
      expect(fetchOnce).not.toHaveBeenCalled()
    },
  )

  it('refuses when any one of several resolved addresses is private', async () => {
    const fetchOnce = network({})
    const result = await checkPrice(
      PAGE,
      deps(fetchOnce, { resolve: async () => ['93.184.216.34', '10.0.0.1'] }),
    )
    expect(result).toMatchObject({ ok: false, kind: 'invalid-url' })
    expect(fetchOnce).not.toHaveBeenCalled()
  })

  it('revalidates a redirect: one to a private name is never followed', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async (url) =>
      url.pathname === '/robots.txt'
        ? robots('')
        : {
            status: 302,
            contentType: null,
            location: 'https://localhost/admin',
            body: '',
          },
    )
    const result = await checkPrice(PAGE, deps(fetchOnce))
    expect(result).toMatchObject({ ok: false, kind: 'invalid-url' })
    expect(fetchOnce.mock.calls.map(([u]) => u.hostname)).not.toContain(
      'localhost',
    )
  })

  it('revalidates the resolved address of a redirect target', async () => {
    const resolve = vi.fn(async (host: string) =>
      host === 'evil.example.net' ? ['10.1.2.3'] : ['93.184.216.34'],
    )
    const fetchOnce = vi.fn<FetchOnce>(async (url) =>
      url.pathname === '/robots.txt'
        ? robots('')
        : {
            status: 301,
            contentType: null,
            location: 'https://evil.example.net/x',
            body: '',
          },
    )
    const result = await checkPrice(PAGE, deps(fetchOnce, { resolve }))
    expect(result).toMatchObject({ ok: false, kind: 'invalid-url' })
    expect(
      fetchOnce.mock.calls.every(([u]) => u.hostname !== 'evil.example.net'),
    ).toBe(true)
  })

  it('gives up on endless redirects', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async (url) =>
      url.pathname === '/robots.txt'
        ? robots('')
        : { status: 302, contentType: null, location: '/again', body: '' },
    )
    const result = await checkPrice(PAGE, deps(fetchOnce))
    expect(result).toMatchObject({ ok: false, kind: 'http-error' })
    expect(fetchOnce.mock.calls.length).toBeLessThanOrEqual(5)
  })

  it('honours an allowed-hosts list', async () => {
    const fetchOnce = network({})
    const result = await checkPrice(
      PAGE,
      deps(fetchOnce, { allowedHosts: ['nordstrom.com'] }),
    )
    expect(result).toMatchObject({ ok: false, kind: 'invalid-url' })
    expect(fetchOnce).not.toHaveBeenCalled()
  })
})

describe('checkPrice: robots.txt', () => {
  const page = { [PAGE]: html(fixture('jsonld-single-offer.html')) }

  it('refuses a page robots.txt disallows for this app, and never requests it', async () => {
    const fetchOnce = network(
      page,
      robots('User-agent: *\nDisallow: /products/'),
    )
    const result = await checkPrice(PAGE, deps(fetchOnce))
    expect(result).toMatchObject({ ok: false, kind: 'robots-disallowed' })
    expect(fetchOnce.mock.calls.map(([u]) => u.pathname)).toEqual([
      '/robots.txt',
    ])
  })

  it('refuses when robots.txt singles this app out', async () => {
    const fetchOnce = network(
      page,
      robots(
        `User-agent: ${ROBOTS_TOKEN}\nDisallow: /\n\nUser-agent: *\nAllow: /`,
      ),
    )
    expect(await checkPrice(PAGE, deps(fetchOnce))).toMatchObject({
      ok: false,
      kind: 'robots-disallowed',
    })
  })

  it('allows a page when robots.txt allows it, is empty, or is missing (404)', async () => {
    for (const response of [
      robots('User-agent: *\nDisallow: /cart'),
      robots(''),
      robots('Not found', 404),
    ]) {
      const fetchOnce = network(page, response)
      expect(await checkPrice(PAGE, deps(fetchOnce))).toMatchObject({
        ok: true,
      })
    }
  })

  it('does not fetch the page when robots.txt cannot be read', async () => {
    for (const response of [
      robots('', 500),
      robots('', 503),
      new Error('boom'),
    ]) {
      const fetchOnce = network(page, response)
      const result = await checkPrice(PAGE, deps(fetchOnce))
      expect(result).toMatchObject({ ok: false, kind: 'robots-disallowed' })
      expect(fetchOnce.mock.calls.map(([u]) => u.pathname)).toEqual([
        '/robots.txt',
      ])
    }
  })

  it('treats a 403 on robots.txt as the store blocking Snag, and stops', async () => {
    const fetchOnce = network(page, robots('', 403))
    const result = await checkPrice(PAGE, deps(fetchOnce))
    expect(result).toMatchObject({ ok: false, kind: 'blocked' })
    expect(fetchOnce).toHaveBeenCalledTimes(1)
  })

  it('checks robots.txt of the site a redirect lands on, too', async () => {
    const seen: string[] = []
    const fetchOnce = vi.fn<FetchOnce>(async (url) => {
      seen.push(`${url.hostname}${url.pathname}`)
      if (url.pathname === '/robots.txt') {
        return url.hostname === 'other.example.org'
          ? robots('User-agent: *\nDisallow: /')
          : robots('')
      }
      return {
        status: 302,
        contentType: null,
        location: 'https://other.example.org/p',
        body: '',
      }
    })
    const result = await checkPrice(PAGE, deps(fetchOnce))
    expect(result).toMatchObject({ ok: false, kind: 'robots-disallowed' })
    expect(seen).not.toContain('other.example.org/p')
  })
})

describe('checkPrice: stores that say no', () => {
  it.each([401, 403, 429, 503])(
    'HTTP %i is a typed "blocked" failure, tried exactly once',
    async (status) => {
      const fetchOnce = network({ [PAGE]: html('', status) })
      const result = await checkPrice(PAGE, deps(fetchOnce))
      expect(result).toMatchObject({ ok: false, kind: 'blocked' })
      // robots.txt, then the page: no second attempt, no other headers.
      expect(fetchOnce).toHaveBeenCalledTimes(2)
    },
  )

  it('recognises a captcha page that answers 200 and stops', async () => {
    const fetchOnce = network({ [PAGE]: html(fixture('captcha.html')) })
    expect(await checkPrice(PAGE, deps(fetchOnce))).toMatchObject({
      ok: false,
      kind: 'blocked',
    })
    expect(fetchOnce).toHaveBeenCalledTimes(2)
  })

  it('does not call a real product page "blocked" just because its scripts mention a captcha', async () => {
    const body = fixture('jsonld-single-offer.html').replace(
      '</body>',
      '<script src="https://www.google.com/recaptcha/api.js"></script></body>',
    )
    const fetchOnce = network({ [PAGE]: html(body) })
    expect(await checkPrice(PAGE, deps(fetchOnce))).toMatchObject({ ok: true })
  })

  it('reports a missing page, other errors and non-web pages plainly', async () => {
    expect(
      await checkPrice(PAGE, deps(network({ [PAGE]: html('', 404) }))),
    ).toMatchObject({ ok: false, kind: 'not-found' })
    expect(
      await checkPrice(PAGE, deps(network({ [PAGE]: html('', 500) }))),
    ).toMatchObject({ ok: false, kind: 'http-error' })
    expect(
      await checkPrice(
        PAGE,
        deps(
          network({
            [PAGE]: {
              status: 200,
              contentType: 'application/pdf',
              location: null,
              body: '',
            },
          }),
        ),
      ),
    ).toMatchObject({ ok: false, kind: 'not-html' })
  })

  it('reports an unreadable price and a missing price as typed failures', async () => {
    expect(
      await checkPrice(
        PAGE,
        deps(network({ [PAGE]: html(fixture('jsonld-malformed.html')) })),
      ),
    ).toMatchObject({ ok: false, kind: 'malformed' })
    expect(
      await checkPrice(
        PAGE,
        deps(network({ [PAGE]: html(fixture('no-price.html')) })),
      ),
    ).toMatchObject({ ok: false, kind: 'no-price' })
    expect(
      await checkPrice(
        PAGE,
        deps(network({ [PAGE]: html(fixture('jsonld-aggregate-range.html')) })),
      ),
    ).toMatchObject({ ok: false, kind: 'price-range' })
  })

  it('reports an unknown host and a hanging server', async () => {
    const down = network({})
    expect(
      await checkPrice(
        PAGE,
        deps(down, {
          resolve: async () => {
            throw new Error('ENOTFOUND')
          },
        }),
      ),
    ).toMatchObject({ ok: false, kind: 'unreachable' })

    const slow: FetchOnce = async (url, _addresses, timeoutMs) =>
      url.pathname === '/robots.txt'
        ? robots('')
        : new Promise((_, reject) =>
            setTimeout(
              () => reject(new Error('timeout')),
              Math.min(timeoutMs, 20),
            ),
          )
    expect(await checkPrice(PAGE, deps(slow))).toMatchObject({
      ok: false,
      kind: 'timeout',
    })
  })

  it('never returns the raw page or any retailer text beyond our own reasons', async () => {
    const fetchOnce = network({
      [PAGE]: html('<h1>SECRET-MARKER</h1>', 200),
    })
    const result = await checkPrice(PAGE, deps(fetchOnce))
    expect(JSON.stringify(result)).not.toContain('SECRET-MARKER')
  })
})

describe('isAllowedByRobots', () => {
  const allowed = (txt: string, path: string) =>
    isAllowedByRobots(txt, ROBOTS_TOKEN, path)

  it('allows everything when there are no rules or no matching group', () => {
    expect(allowed('', '/a')).toBe(true)
    expect(allowed('User-agent: Googlebot\nDisallow: /', '/a')).toBe(true)
    expect(allowed('User-agent: *\nDisallow:', '/a')).toBe(true)
  })

  it('applies the longest matching rule, and Allow wins a tie', () => {
    const txt = 'User-agent: *\nDisallow: /products/\nAllow: /products/public'
    expect(allowed(txt, '/products/secret')).toBe(false)
    expect(allowed(txt, '/products/public-page')).toBe(true)
    expect(allowed('User-agent: *\nAllow: /x\nDisallow: /x', '/x')).toBe(true)
  })

  it('supports * and $ in patterns, and matches the query string', () => {
    expect(allowed('User-agent: *\nDisallow: /*?color=', '/p?color=red')).toBe(
      false,
    )
    expect(allowed('User-agent: *\nDisallow: /*?color=', '/p')).toBe(true)
    expect(allowed('User-agent: *\nDisallow: /*.pdf$', '/a.pdf')).toBe(false)
    expect(allowed('User-agent: *\nDisallow: /*.pdf$', '/a.pdf.html')).toBe(
      true,
    )
  })

  it('prefers the group naming this app over *, ignores comments and case', () => {
    const txt = [
      '# comment',
      'USER-AGENT: *',
      'Disallow: / # everyone',
      '',
      'User-Agent: snagpricecheck',
      'Allow: /',
    ].join('\n')
    expect(allowed(txt, '/anything')).toBe(true)
  })

  it('merges consecutive user-agent lines into one group', () => {
    const txt = 'User-agent: foo\nUser-agent: *\nDisallow: /private'
    expect(allowed(txt, '/private/x')).toBe(false)
  })
})

describe('createRateLimiter', () => {
  it('allows the limit, refuses beyond it, and resets after the window', () => {
    let now = 0
    const limiter = createRateLimiter({
      limit: 3,
      windowMs: 1000,
      now: () => now,
    })
    expect([1, 2, 3, 4].map(() => limiter.allow('a'))).toEqual([
      true,
      true,
      true,
      false,
    ])
    expect(limiter.allow('b')).toBe(true) // another caller is unaffected
    now = 1000
    expect(limiter.allow('a')).toBe(true)
  })

  it('stays bounded when many different callers arrive', () => {
    const limiter = createRateLimiter({ limit: 1, windowMs: 1000, maxKeys: 5 })
    for (let i = 0; i < 50; i++) expect(limiter.allow(`k${i}`)).toBe(true)
  })
})

describe('GET /api/check-price', () => {
  const api = (target?: string) =>
    `https://snag.example/api/check-price${target === undefined ? '' : `?url=${encodeURIComponent(target)}`}`
  const fresh = () => createRateLimiter({ limit: 10, windowMs: 60_000 })

  it('answers JSON that is never cached', async () => {
    const fetchOnce = network({
      [PAGE]: html(fixture('jsonld-single-offer.html')),
    })
    const response = await handleCheckPrice(
      new Request(api(PAGE)),
      deps(fetchOnce),
      fresh(),
    )
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toMatch(/^application\/json/)
    expect(response.headers.get('cache-control')).toBe('no-store')
    expect(await response.json()).toMatchObject({
      ok: true,
      price: { priceCents: 6800 },
    })
  })

  it('answers a blocked store with 200 and a typed failure', async () => {
    const fetchOnce = network({ [PAGE]: html('', 403) })
    const response = await handleCheckPrice(
      new Request(api(PAGE)),
      deps(fetchOnce),
      fresh(),
    )
    expect(response.status).toBe(200)
    expect(await response.json()).toMatchObject({ ok: false, kind: 'blocked' })
  })

  it('answers 400 for a bad link and 405 for any other method, without fetching', async () => {
    const fetchOnce = network({})
    const bad = await handleCheckPrice(
      new Request(api('http://shop.example.com/p')),
      deps(fetchOnce),
      fresh(),
    )
    expect(bad.status).toBe(400)
    const post = await handleCheckPrice(
      new Request(api(PAGE), { method: 'POST' }),
      deps(fetchOnce),
      fresh(),
    )
    expect(post.status).toBe(405)
    expect(post.headers.get('allow')).toBe('GET')
    expect(fetchOnce).not.toHaveBeenCalled()
  })

  it('rate limits per caller with 429 and Retry-After, before any fetch', async () => {
    const fetchOnce = network({
      [PAGE]: html(fixture('jsonld-single-offer.html')),
    })
    const limiter = createRateLimiter({ limit: 2, windowMs: 60_000 })
    const ask = (ip: string) =>
      handleCheckPrice(
        new Request(api(PAGE), { headers: { 'x-forwarded-for': ip } }),
        deps(fetchOnce),
        limiter,
      )
    expect((await ask('1.1.1.1')).status).toBe(200)
    expect((await ask('1.1.1.1')).status).toBe(200)
    const limited = await ask('1.1.1.1')
    expect(limited.status).toBe(429)
    expect(limited.headers.get('retry-after')).toBe('60')
    expect(await limited.json()).toMatchObject({
      ok: false,
      kind: 'rate-limited',
    })
    expect((await ask('2.2.2.2')).status).toBe(200)
    // 3 allowed checks = 3 robots + 3 page requests; the limited one fetched nothing.
    expect(fetchOnce).toHaveBeenCalledTimes(6)
  })
})
