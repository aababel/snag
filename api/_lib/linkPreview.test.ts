// @vitest-environment node
import { describe, expect, it, vi } from 'vitest'
import {
  extractImageUrl,
  getPreview,
  isPublicAddress,
  parseAllowedHosts,
  pinnedLookup,
  validateTargetUrl,
  type FetchOnce,
  type Resolver,
} from './linkPreview'

const PAGE = 'https://shop.example.com/products/boot'

describe('extractImageUrl (hand-written HTML, no network)', () => {
  const html = (head: string) =>
    `<!doctype html><html><head>${head}</head><body></body></html>`
  const image = (head: string, page = PAGE) => extractImageUrl(html(head), page)

  it('reads og:image', () => {
    expect(
      image(
        '<meta property="og:image" content="https://cdn.example.com/a.jpg">',
      ),
    ).toBe('https://cdn.example.com/a.jpg')
  })

  it('handles content before property, single quotes, unquoted values and uppercase tags', () => {
    expect(
      image(
        `<meta content='https://cdn.example.com/b.jpg' property='og:image'>`,
      ),
    ).toBe('https://cdn.example.com/b.jpg')
    expect(
      image('<META PROPERTY=og:image CONTENT=https://cdn.example.com/c.jpg>'),
    ).toBe('https://cdn.example.com/c.jpg')
    expect(
      image(
        '<meta  property = "og:image"\n  content = "https://cdn.example.com/d.jpg" />',
      ),
    ).toBe('https://cdn.example.com/d.jpg')
  })

  it('accepts name= as well as property=', () => {
    expect(
      image('<meta name="og:image" content="https://cdn.example.com/e.jpg">'),
    ).toBe('https://cdn.example.com/e.jpg')
  })

  it('falls back to twitter:image, and prefers og:image when both are present', () => {
    expect(
      image(
        '<meta name="twitter:image" content="https://cdn.example.com/t.jpg">',
      ),
    ).toBe('https://cdn.example.com/t.jpg')
    expect(
      image(
        '<meta name="twitter:image" content="https://cdn.example.com/t.jpg"><meta property="og:image" content="https://cdn.example.com/o.jpg">',
      ),
    ).toBe('https://cdn.example.com/o.jpg')
  })

  it('decodes HTML entities', () => {
    expect(
      image(
        '<meta property="og:image" content="https://cdn.example.com/a.jpg?w=1&amp;h=2&#38;q=&quot;x&quot;&#x27;">',
      ),
    ).toBe('https://cdn.example.com/a.jpg?w=1&h=2&q=%22x%22%27')
  })

  it('resolves relative and protocol-relative URLs against the page', () => {
    expect(image('<meta property="og:image" content="/img/a.jpg">')).toBe(
      'https://shop.example.com/img/a.jpg',
    )
    expect(
      image(
        '<meta property="og:image" content="a.jpg">',
        'https://shop.example.com/products/boot',
      ),
    ).toBe('https://shop.example.com/products/a.jpg')
    expect(
      image('<meta property="og:image" content="//cdn.example.com/p.jpg">'),
    ).toBe('https://cdn.example.com/p.jpg')
  })

  it('returns null when there is no image tag, or an empty one', () => {
    expect(image('<title>Boot</title>')).toBeNull()
    expect(image('<meta property="og:image" content="">')).toBeNull()
    expect(image('<meta property="og:image">')).toBeNull()
    expect(extractImageUrl('', PAGE)).toBeNull()
  })

  it.each([
    'javascript:alert(1)',
    'data:image/png;base64,AAAA',
    'file:///etc/passwd',
    'ftp://example.com/a.jpg',
    'blob:https://example.com/x',
  ])(
    'rejects the non-http(s) scheme %s and moves on to the next candidate',
    (bad) => {
      expect(image(`<meta property="og:image" content="${bad}">`)).toBeNull()
      expect(
        image(
          `<meta property="og:image" content="${bad}"><meta name="twitter:image" content="https://cdn.example.com/ok.jpg">`,
        ),
      ).toBe('https://cdn.example.com/ok.jpg')
    },
  )

  it('allows http images (the app decides whether to use them)', () => {
    expect(
      image(
        '<meta property="og:image" content="http://cdn.example.com/a.jpg">',
      ),
    ).toBe('http://cdn.example.com/a.jpg')
  })

  it('ignores unrelated meta tags and tags inside comments are not special-cased away', () => {
    expect(
      image(
        '<meta property="og:title" content="Boot"><meta property="og:image:alt" content="x"><meta property="og:image" content="https://cdn.example.com/a.jpg">',
      ),
    ).toBe('https://cdn.example.com/a.jpg')
  })
})

describe('isPublicAddress', () => {
  it.each([
    '127.0.0.1',
    '127.255.255.254',
    '10.0.0.1',
    '172.16.0.1',
    '172.31.255.255',
    '192.168.1.1',
    '169.254.169.254',
    '169.254.0.1',
    '0.0.0.0',
    '100.64.0.1',
    '192.0.0.1',
    '198.18.0.1',
    '224.0.0.1',
    '240.0.0.1',
    '255.255.255.255',
    '::',
    '::1',
    'fe80::1',
    'fc00::1',
    'fd00:ec2::254',
    'ff02::1',
    '::ffff:127.0.0.1',
    '::ffff:10.0.0.1',
    '::ffff:7f00:1',
    '64:ff9b::7f00:1',
    '2002:7f00:1::',
    '2001:db8::1',
    'not an ip',
    '',
  ])('rejects %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(false)
  })

  it.each([
    '93.184.216.34',
    '8.8.8.8',
    '172.15.0.1',
    '172.32.0.1',
    '1.1.1.1',
    '2606:2800:220:1:248:1893:25c8:1946',
    '2001:4860:4860::8888',
    '::ffff:8.8.8.8',
  ])('accepts the public address %s', (ip) => {
    expect(isPublicAddress(ip)).toBe(true)
  })
})

describe('validateTargetUrl', () => {
  it('accepts an https page', () => {
    const r = validateTargetUrl('https://shop.example.com/a?b=1', null)
    expect(r.ok && r.url.href).toBe('https://shop.example.com/a?b=1')
  })

  it.each([
    [null, /link/i],
    ['', /link/i],
    ['not a url', /link/i],
    ['http://shop.example.com/a', /https/i],
    ['ftp://shop.example.com/a', /https/i],
    ['javascript:alert(1)', /https/i],
    ['file:///etc/passwd', /https/i],
    ['https://user:pass@shop.example.com/', /credentials/i],
    ['https://shop.example.com:8443/', /port/i],
    ['https://localhost/', /not allowed/i],
    ['https://foo.localhost/', /not allowed/i],
    ['https://127.0.0.1/', /address/i],
    ['https://93.184.216.34/', /address/i],
    ['https://[::1]/', /address/i],
    ['https://[::ffff:7f00:1]/', /address/i],
    ['https://2130706433/', /address/i],
    ['https://0x7f.0.0.1/', /address/i],
    ['https://printer.local/', /not allowed/i],
    ['https://metadata.google.internal/', /not allowed/i],
  ])('rejects %j', (raw, reason) => {
    const r = validateTargetUrl(raw, null)
    expect(r.ok).toBe(false)
    expect(!r.ok && r.reason).toMatch(reason)
  })

  it('honours LINK_PREVIEW_ALLOWED_HOSTS (exact host or its subdomains)', () => {
    const allowed = parseAllowedHosts(' Shop.Example.com , cdn.example.org ')
    expect(allowed).toEqual(['shop.example.com', 'cdn.example.org'])
    expect(validateTargetUrl('https://shop.example.com/a', allowed).ok).toBe(
      true,
    )
    expect(
      validateTargetUrl('https://www.shop.example.com/a', allowed).ok,
    ).toBe(true)
    expect(
      validateTargetUrl('https://evilshop.example.com/a', allowed).ok,
    ).toBe(false)
    expect(
      validateTargetUrl('https://shop.example.com.evil.com/a', allowed).ok,
    ).toBe(false)
  })

  it('treats an unset or empty list as "any public host"', () => {
    expect(parseAllowedHosts(undefined)).toBeNull()
    expect(parseAllowedHosts('')).toBeNull()
    expect(parseAllowedHosts(' , ')).toBeNull()
  })
})

describe('getPreview (injected resolver and fetcher; no real requests)', () => {
  const PAGE_HTML = (img: string) =>
    `<html><head><meta property="og:image" content="${img}"></head></html>`
  const ok = (html: string) => ({
    status: 200,
    contentType: 'text/html; charset=utf-8',
    location: null,
    body: html,
  })
  const resolvesTo =
    (map: Record<string, string[]>): Resolver =>
    async (host) => {
      const found = map[host]
      if (!found) throw new Error('ENOTFOUND')
      return found
    }
  const PUBLIC = {
    'shop.example.com': ['93.184.216.34'],
    'cdn.example.com': ['93.184.216.35'],
  }

  it('returns the image of a normal page, resolving hosts first and sending nothing else', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () =>
      ok(PAGE_HTML('https://cdn.example.com/a.jpg')),
    )
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: null,
    })
    expect(r).toEqual({ imageUrl: 'https://cdn.example.com/a.jpg' })
    expect(fetchOnce).toHaveBeenCalledTimes(1)
    const [url, addresses] = fetchOnce.mock.calls[0]!
    expect(url.href).toBe(PAGE)
    expect(addresses).toEqual(['93.184.216.34']) // the validated address is the one connected to
  })

  it.each([
    ['loopback', ['127.0.0.1']],
    ['private', ['10.1.2.3']],
    ['link-local metadata', ['169.254.169.254']],
    ['IPv6 loopback', ['::1']],
    ['one bad address among good ones', ['93.184.216.34', '192.168.0.9']],
  ])(
    'refuses a host that resolves to %s, without fetching',
    async (_name, addresses) => {
      const fetchOnce = vi.fn<FetchOnce>()
      const r = await getPreview(PAGE, {
        resolve: resolvesTo({ 'shop.example.com': addresses }),
        fetchOnce,
        allowedHosts: null,
      })
      expect(r.imageUrl).toBeNull()
      expect(r.reason).toMatch(/not a public address|private|public/i)
      expect(fetchOnce).not.toHaveBeenCalled()
    },
  )

  it('reports an unresolvable host', async () => {
    const r = await getPreview('https://nope.example.com/a', {
      resolve: resolvesTo(PUBLIC),
      fetchOnce: vi.fn<FetchOnce>(),
      allowedHosts: null,
    })
    expect(r).toEqual({
      imageUrl: null,
      reason: expect.stringMatching(/find that site|resolve/i),
    })
  })

  it('follows a redirect to another public host, validating it too', async () => {
    const fetchOnce = vi
      .fn<FetchOnce>()
      .mockResolvedValueOnce({
        status: 301,
        contentType: null,
        location: 'https://cdn.example.com/moved',
        body: '',
      })
      .mockResolvedValueOnce(ok(PAGE_HTML('/img.jpg')))
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: null,
    })
    expect(r.imageUrl).toBe('https://cdn.example.com/img.jpg') // relative to the FINAL page
    expect(fetchOnce).toHaveBeenCalledTimes(2)
  })

  it('refuses a redirect to a private host, a bad scheme, or an IP literal, and does not fetch it', async () => {
    for (const location of [
      'https://internal.example.com/',
      'http://shop.example.com/downgrade',
      'https://127.0.0.1/admin',
      'file:///etc/passwd',
      'https://[::1]/',
    ]) {
      const fetchOnce = vi.fn<FetchOnce>().mockResolvedValueOnce({
        status: 302,
        contentType: null,
        location,
        body: '',
      })
      const r = await getPreview(PAGE, {
        resolve: resolvesTo({
          ...PUBLIC,
          'internal.example.com': ['10.0.0.5'],
        }),
        fetchOnce,
        allowedHosts: null,
      })
      expect(r.imageUrl, location).toBeNull()
      expect(fetchOnce, location).toHaveBeenCalledTimes(1)
    }
  })

  it('gives up after 3 redirects', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () => ({
      status: 302,
      contentType: null,
      location: 'https://shop.example.com/again',
      body: '',
    }))
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: null,
    })
    expect(r.imageUrl).toBeNull()
    expect(r.reason).toMatch(/redirect/i)
    expect(fetchOnce).toHaveBeenCalledTimes(4) // the page plus 3 redirects
  })

  it.each([403, 429, 401, 503])(
    'reports a store block (HTTP %i) and does not retry',
    async (status) => {
      const fetchOnce = vi.fn<FetchOnce>(async () => ({
        status,
        contentType: 'text/html',
        location: null,
        body: 'blocked',
      }))
      const r = await getPreview(PAGE, {
        resolve: resolvesTo(PUBLIC),
        fetchOnce,
        allowedHosts: null,
      })
      expect(r.imageUrl).toBeNull()
      expect(r.reason).toMatch(/block/i)
      expect(fetchOnce).toHaveBeenCalledTimes(1)
    },
  )

  it('recognises a captcha page that has no image', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () =>
      ok(
        '<html><title>Are you a robot?</title><div class="g-recaptcha captcha"></div></html>',
      ),
    )
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: null,
    })
    expect(r.imageUrl).toBeNull()
    expect(r.reason).toMatch(/captcha|block/i)
  })

  it('refuses a response that is not HTML', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () => ({
      status: 200,
      contentType: 'application/pdf',
      location: null,
      body: '%PDF',
    }))
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: null,
    })
    expect(r).toEqual({
      imageUrl: null,
      reason: expect.stringMatching(/web page/i),
    })
  })

  it('says so when the page has no image', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () =>
      ok('<html><head><title>x</title></head></html>'),
    )
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: null,
    })
    expect(r).toEqual({
      imageUrl: null,
      reason: expect.stringMatching(/no image/i),
    })
  })

  it('turns a network error or timeout into a calm reason', async () => {
    const fetchOnce = vi.fn<FetchOnce>(async () => {
      throw new Error('socket hang up')
    })
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: null,
    })
    expect(r.imageUrl).toBeNull()
    expect(r.reason).toMatch(/could not|couldn't|reach/i)
  })

  it('enforces the allowed-hosts list on the first URL and on redirects', async () => {
    const allowed = ['shop.example.com']
    const fetchOnce = vi.fn<FetchOnce>().mockResolvedValueOnce({
      status: 302,
      contentType: null,
      location: 'https://cdn.example.com/x',
      body: '',
    })
    const r = await getPreview(PAGE, {
      resolve: resolvesTo(PUBLIC),
      fetchOnce,
      allowedHosts: allowed,
    })
    expect(r.imageUrl).toBeNull()
    expect(r.reason).toMatch(/not allowed/i)
    expect(fetchOnce).toHaveBeenCalledTimes(1)
    const blocked = await getPreview('https://cdn.example.com/x', {
      resolve: resolvesTo(PUBLIC),
      fetchOnce: vi.fn<FetchOnce>(),
      allowedHosts: allowed,
    })
    expect(blocked.reason).toMatch(/not allowed/i)
  })
})

describe('pinnedLookup', () => {
  it('connects to the validated address whatever DNS would say now (no rebinding)', async () => {
    const lookup = pinnedLookup(['93.184.216.34'])
    const single = await new Promise((resolve) =>
      lookup('shop.example.com', {}, (e, address, family) =>
        resolve({ e, address, family }),
      ),
    )
    expect(single).toEqual({ e: null, address: '93.184.216.34', family: 4 })
    const all = await new Promise((resolve) =>
      lookup('shop.example.com', { all: true }, (e, list) =>
        resolve({ e, list }),
      ),
    )
    expect(all).toEqual({
      e: null,
      list: [{ address: '93.184.216.34', family: 4 }],
    })
  })

  it('reports the family of an IPv6 address', async () => {
    const lookup = pinnedLookup(['2606:2800:220:1:248:1893:25c8:1946'])
    const r = await new Promise((resolve) =>
      lookup('x', {}, (e, address, family) => resolve({ address, family })),
    )
    expect(r).toEqual({
      address: '2606:2800:220:1:248:1893:25c8:1946',
      family: 6,
    })
  })
})
