import { lookup as dnsLookup } from 'node:dns/promises'
import https from 'node:https'
import { isIP } from 'node:net'

/**
 * Finds the picture a store shows for a product page (its Open Graph image).
 * It returns only the image's address, never the image itself.
 *
 * This code runs on a public, unauthenticated endpoint and makes requests to
 * addresses a stranger can choose, so it is written as an SSRF boundary:
 * https only, no credentials or custom ports, no IP-literal hosts, hostnames
 * resolved and every address checked as public, the validated address pinned
 * for the connection (no DNS rebinding), every redirect re-validated (at most
 * 3), a 5 second budget, at most about 512 KB of HTML read, no cookies, an
 * honest User-Agent, and no retry or workaround when a store says no.
 */

export interface PreviewResult {
  imageUrl: string | null
  reason?: string
}

export const USER_AGENT = 'SnagLinkPreview/1.0 (personal app)'
export const MAX_REDIRECTS = 3
export const TIMEOUT_MS = 5000
export const MAX_BYTES = 512 * 1024

// --- addresses -------------------------------------------------------------

function ipv4Octets(ip: string): number[] | null {
  if (isIP(ip) !== 4) return null
  return ip.split('.').map(Number)
}

function isPublicIPv4(o: number[]): boolean {
  const [a, b, c] = o as [number, number, number, number]
  if (a === 0 || a === 10 || a === 127) return false
  if (a === 100 && b >= 64 && b <= 127) return false // carrier-grade NAT
  if (a === 169 && b === 254) return false // link-local, cloud metadata
  if (a === 172 && b >= 16 && b <= 31) return false
  if (a === 192 && b === 0 && (c === 0 || c === 2)) return false
  if (a === 192 && b === 88 && c === 99) return false
  if (a === 192 && b === 168) return false
  if (a === 198 && (b === 18 || b === 19)) return false
  if (a === 198 && b === 51 && c === 100) return false
  if (a === 203 && b === 0 && c === 113) return false
  if (a >= 224) return false // multicast, reserved, broadcast
  return true
}

/** Eight 16-bit groups of an IPv6 address, or null if it is not one. */
function ipv6Groups(ip: string): number[] | null {
  if (isIP(ip) !== 6) return null
  let text = ip.toLowerCase()
  const zone = text.indexOf('%')
  if (zone >= 0) text = text.slice(0, zone)
  // An embedded IPv4 tail ("::ffff:1.2.3.4") becomes two groups.
  const tail = /(\d+\.\d+\.\d+\.\d+)$/.exec(text)
  if (tail) {
    const o = ipv4Octets(tail[1]!)
    if (!o) return null
    text =
      text.slice(0, -tail[1]!.length) +
      ((o[0]! << 8) | o[1]!).toString(16) +
      ':' +
      ((o[2]! << 8) | o[3]!).toString(16)
  }
  const [head, rest, extra] = text.split('::')
  if (extra !== undefined) return null
  const left = head ? head.split(':') : []
  const right = rest ? rest.split(':') : []
  const missing = 8 - left.length - right.length
  if (rest === undefined ? left.length !== 8 : missing < 1) return null
  const all = [
    ...left,
    ...Array<string>(rest === undefined ? 0 : missing).fill('0'),
    ...right,
  ]
  const groups = all.map((g) => Number.parseInt(g, 16))
  return groups.length === 8 &&
    groups.every((g) => Number.isInteger(g) && g >= 0 && g <= 0xffff)
    ? groups
    : null
}

function embeddedV4(hi: number, lo: number): number[] {
  return [hi >> 8, hi & 0xff, lo >> 8, lo & 0xff]
}

/** True only for an address a stranger's server could legitimately have. */
export function isPublicAddress(ip: string): boolean {
  const v4 = ipv4Octets(ip)
  if (v4) return isPublicIPv4(v4)
  const g = ipv6Groups(ip)
  if (!g) return false
  const [g0, g1, g2, g3, g4, g5, g6, g7] = g as [
    number,
    number,
    number,
    number,
    number,
    number,
    number,
    number,
  ]
  if (g.every((x) => x === 0)) return false // ::
  if (g0 === 0 && g1 === 0 && g2 === 0 && g3 === 0 && g4 === 0) {
    // ::1, ::ffff:a.b.c.d (mapped), ::a.b.c.d (compatible): judge the IPv4 inside.
    if (g5 === 0xffff || g5 === 0) return isPublicIPv4(embeddedV4(g6, g7))
  }
  if (g0 === 0x64 && g1 === 0xff9b) {
    // NAT64: 64:ff9b::/96 embeds an IPv4; 64:ff9b:1::/48 is local-use.
    return g2 === 0 && g3 === 0 && g4 === 0 && g5 === 0
      ? isPublicIPv4(embeddedV4(g6, g7))
      : false
  }
  if (g0 === 0x2002) return isPublicIPv4(embeddedV4(g1, g2)) // 6to4
  if ((g0 & 0xffc0) === 0xfe80) return false // link-local
  if ((g0 & 0xfe00) === 0xfc00) return false // unique local, incl. AWS fd00:ec2::254
  if ((g0 & 0xff00) === 0xff00) return false // multicast
  if (g0 === 0x2001 && g1 === 0x0db8) return false // documentation
  if (g0 === 0x2001 && g1 === 0) return false // Teredo
  if (g0 === 0x0100 && g1 === 0 && g2 === 0 && g3 === 0) return false // discard
  return true
}

// --- URLs ------------------------------------------------------------------

/** `LINK_PREVIEW_ALLOWED_HOSTS`: comma separated; unset or empty means any public host. */
export function parseAllowedHosts(value: string | undefined): string[] | null {
  const hosts = (value ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean)
  return hosts.length > 0 ? hosts : null
}

const BLOCKED_NAMES =
  /(^|\.)(localhost|local|internal|localdomain|home\.arpa|lan|intranet)$/

export type Validated = { ok: true; url: URL } | { ok: false; reason: string }

export function validateTargetUrl(
  raw: string | null,
  allowedHosts: readonly string[] | null,
): Validated {
  if (raw === null || raw.trim() === '') {
    return { ok: false, reason: 'Add a link to a product page first.' }
  }
  let url: URL
  try {
    url = new URL(raw)
  } catch {
    return { ok: false, reason: "That doesn't look like a link." }
  }
  if (url.protocol !== 'https:') {
    return { ok: false, reason: 'Only https links are supported.' }
  }
  if (url.username !== '' || url.password !== '') {
    return { ok: false, reason: 'Links with credentials are not allowed.' }
  }
  if (url.port !== '') {
    return { ok: false, reason: 'Links with a custom port are not allowed.' }
  }
  const host = url.hostname.toLowerCase().replace(/\.$/, '')
  // The URL parser turns 2130706433 and 0x7f.1 into dotted form, so one check
  // covers every way of writing an IPv4 address; IPv6 hosts are bracketed.
  if (host.startsWith('[') || isIP(host) !== 0) {
    return { ok: false, reason: 'Links to a numeric address are not allowed.' }
  }
  if (
    BLOCKED_NAMES.test(host) ||
    host === 'metadata.google.internal' ||
    !host.includes('.')
  ) {
    return { ok: false, reason: 'That site is not allowed.' }
  }
  if (
    allowedHosts &&
    !allowedHosts.some((a) => host === a || host.endsWith(`.${a}`))
  ) {
    return { ok: false, reason: 'That site is not allowed here.' }
  }
  return { ok: true, url }
}

// --- HTML ------------------------------------------------------------------

const ENTITIES: Record<string, string> = {
  amp: '&',
  lt: '<',
  gt: '>',
  quot: '"',
  apos: "'",
  nbsp: ' ',
}

function decodeEntities(text: string): string {
  return text.replace(
    /&(#x[0-9a-f]+|#\d+|[a-z]+);/gi,
    (whole, body: string) => {
      if (body[0] === '#') {
        const code =
          body[1] === 'x' || body[1] === 'X'
            ? Number.parseInt(body.slice(2), 16)
            : Number.parseInt(body.slice(1), 10)
        return Number.isInteger(code) && code > 0 && code <= 0x10ffff
          ? String.fromCodePoint(code)
          : whole
      }
      return ENTITIES[body.toLowerCase()] ?? whole
    },
  )
}

function attributes(tag: string): Map<string, string> {
  const found = new Map<string, string>()
  const attr =
    /([^\s"'<>/=]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+)))?/g
  // Skip "<meta" itself, then read name=value pairs in any order.
  for (const m of tag.slice(5).matchAll(attr)) {
    const name = m[1]!.toLowerCase()
    if (!found.has(name)) found.set(name, m[2] ?? m[3] ?? m[4] ?? '')
  }
  return found
}

const IMAGE_KEYS = [
  'og:image',
  'og:image:url',
  'og:image:secure_url',
  'twitter:image',
  'twitter:image:src',
]

/**
 * The page's Open Graph image (falling back to twitter:image) as an absolute
 * http(s) address, or null. Anything else (data:, javascript:, ...) is skipped.
 */
export function extractImageUrl(html: string, pageUrl: string): string | null {
  const candidates = new Map<string, string[]>()
  for (const tag of html.matchAll(/<meta\b[^>]*>/gi)) {
    const attrs = attributes(tag[0])
    const key = (attrs.get('property') ?? attrs.get('name') ?? '')
      .trim()
      .toLowerCase()
    const content = attrs.get('content')
    if (!IMAGE_KEYS.includes(key) || content === undefined) continue
    const list = candidates.get(key) ?? []
    list.push(decodeEntities(content).trim())
    candidates.set(key, list)
  }
  for (const key of IMAGE_KEYS) {
    for (const value of candidates.get(key) ?? []) {
      if (value === '') continue
      try {
        const resolved = new URL(value, pageUrl)
        if (resolved.protocol === 'https:' || resolved.protocol === 'http:') {
          return resolved.href
        }
      } catch {
        // Not a usable address; try the next candidate.
      }
    }
  }
  return null
}

// --- fetching --------------------------------------------------------------

export interface PageResponse {
  status: number
  contentType: string | null
  location: string | null
  body: string
}

/** Per-request settings; the defaults are the link preview's. */
export interface FetchOptions {
  userAgent?: string
  accept?: string
  /** Content types worth reading; anything else is answered without a body. */
  allowedType?: RegExp
  maxBytes?: number
}

/** One request, to one of the already-validated addresses; never follows redirects. */
export type FetchOnce = (
  url: URL,
  addresses: readonly string[],
  timeoutMs: number,
  options?: FetchOptions,
) => Promise<PageResponse>

export type Resolver = (hostname: string) => Promise<string[]>

export interface Deps {
  resolve: Resolver
  fetchOnce: FetchOnce
  allowedHosts: readonly string[] | null
}

export const nodeResolve: Resolver = async (hostname) =>
  (await dnsLookup(hostname, { all: true })).map((r) => r.address)

type LookupCallback = (
  error: Error | null,
  address: string | { address: string; family: number }[],
  family?: number,
) => void

/** A DNS `lookup` that always answers with the address already validated. */
export function pinnedLookup(addresses: readonly string[]) {
  const address = addresses[0]!
  const family = isIP(address) === 6 ? 6 : 4
  return (
    _hostname: string,
    options: { all?: boolean },
    callback: LookupCallback,
  ) => {
    if (options.all) callback(null, [{ address, family }])
    else callback(null, address, family)
  }
}

const HTML_TYPE = /^(text\/html|application\/xhtml\+xml)\b/i

export const nodeFetchOnce: FetchOnce = (
  url,
  addresses,
  timeoutMs,
  options = {},
) =>
  new Promise<PageResponse>((resolve, reject) => {
    const allowedType = options.allowedType ?? HTML_TYPE
    const maxBytes = options.maxBytes ?? MAX_BYTES
    const request = https.request(
      {
        hostname: url.hostname,
        port: 443,
        path: `${url.pathname}${url.search}`,
        method: 'GET',
        servername: url.hostname,
        agent: false,
        timeout: timeoutMs,
        lookup: pinnedLookup(
          addresses,
        ) as unknown as https.RequestOptions['lookup'],
        headers: {
          'User-Agent': options.userAgent ?? USER_AGENT,
          Accept: options.accept ?? 'text/html,application/xhtml+xml',
          // No compression: nothing to inflate beyond the byte limit.
          'Accept-Encoding': 'identity',
        },
      },
      (response) => {
        const status = response.statusCode ?? 0
        const rawType = response.headers['content-type']
        const contentType = typeof rawType === 'string' ? rawType : null
        const location =
          typeof response.headers.location === 'string'
            ? response.headers.location
            : null
        const redirect = status >= 300 && status < 400
        if (
          redirect ||
          (status < 300 && !(contentType && allowedType.test(contentType)))
        ) {
          response.destroy()
          resolve({ status, contentType, location, body: '' })
          return
        }
        const chunks: Buffer[] = []
        let size = 0
        const finish = () => {
          resolve({
            status,
            contentType,
            location,
            body: new TextDecoder('utf-8').decode(Buffer.concat(chunks)),
          })
        }
        response.on('data', (chunk: Buffer) => {
          chunks.push(chunk)
          size += chunk.length
          if (size >= maxBytes) {
            response.destroy()
            finish()
          }
        })
        response.on('end', finish)
        response.on('error', () => finish())
      },
    )
    request.on('timeout', () => request.destroy(new Error('timeout')))
    request.on('error', reject)
    request.end()
  })

// --- the whole flow --------------------------------------------------------

const BLOCK_STATUSES = new Set([401, 403, 429, 503])
const CAPTCHA =
  /captcha|are you a robot|verify you are (a )?human|unusual traffic|access denied|bot detection/i
const REDIRECTS = new Set([301, 302, 303, 307, 308])

const fail = (reason: string): PreviewResult => ({ imageUrl: null, reason })

async function within<T>(promise: Promise<T>, ms: number): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined
  try {
    return await Promise.race([
      promise,
      new Promise<never>((_, reject) => {
        timer = setTimeout(() => reject(new Error('timeout')), Math.max(1, ms))
      }),
    ])
  } finally {
    clearTimeout(timer)
  }
}

export async function getPreview(
  raw: string | null,
  deps: Deps,
): Promise<PreviewResult> {
  const deadline = Date.now() + TIMEOUT_MS
  const first = validateTargetUrl(raw, deps.allowedHosts)
  if (!first.ok) return fail(first.reason)
  let url = first.url

  try {
    for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
      const host = url.hostname.toLowerCase().replace(/\.$/, '')
      let addresses: string[]
      try {
        addresses = await within(deps.resolve(host), deadline - Date.now())
      } catch (error) {
        return fail(
          error instanceof Error && error.message === 'timeout'
            ? 'The site took too long to answer.'
            : 'We could not find that site.',
        )
      }
      if (addresses.length === 0 || !addresses.every(isPublicAddress)) {
        return fail('That site is not a public address, so it was not fetched.')
      }

      const response = await within(
        deps.fetchOnce(url, addresses, deadline - Date.now()),
        deadline - Date.now(),
      )

      if (REDIRECTS.has(response.status) && response.location) {
        if (hop === MAX_REDIRECTS)
          return fail('The link redirects too many times.')
        const next = validateTargetUrl(
          (() => {
            try {
              return new URL(response.location, url).href
            } catch {
              return null
            }
          })(),
          deps.allowedHosts,
        )
        if (!next.ok) return fail(next.reason)
        url = next.url
        continue
      }
      if (BLOCK_STATUSES.has(response.status)) {
        return fail('The store blocked the request.')
      }
      if (response.status < 200 || response.status >= 300) {
        return fail(
          `The store answered with an error (HTTP ${response.status}).`,
        )
      }
      if (!response.contentType || !HTML_TYPE.test(response.contentType)) {
        return fail('That link did not return a web page.')
      }
      const imageUrl = extractImageUrl(response.body, url.href)
      if (imageUrl) return { imageUrl }
      if (CAPTCHA.test(response.body.slice(0, 20_000))) {
        return fail('The store asked for a captcha or blocked the request.')
      }
      return fail('That page has no image to use.')
    }
    return fail('The link redirects too many times.')
  } catch (error) {
    return fail(
      error instanceof Error && /timeout/i.test(error.message)
        ? 'The site took too long to answer.'
        : 'We could not reach that site.',
    )
  }
}
