import {
  isPublicAddress,
  MAX_REDIRECTS,
  validateTargetUrl,
  type FetchOnce,
  type FetchOptions,
  type PageResponse,
  type Resolver,
} from './linkPreview.js'
import {
  extractPrice,
  type ExtractedPrice,
  type ExtractionFailureKind,
} from './priceParsers.js'
import { isAllowedByRobots } from './robots.js'

/**
 * Fetches one public product page, once, and reads its price. It is a
 * user-triggered check ("Check price"), not a crawler.
 *
 * It reuses the link preview's SSRF boundary (https only, no credentials or
 * ports or IP-literal hosts, every address resolved and checked as public and
 * pinned for the connection, every redirect re-validated) and adds:
 * - an honest User-Agent that names the app,
 * - robots.txt is read and obeyed for every address fetched; if it cannot be
 *   read the page is not fetched,
 * - one try per tap: a 403/429/challenge page is a typed failure and nothing
 *   is retried or worked around,
 * - a 1.5 MB cap on the page and 64 KB on robots.txt, and an overall 8 second
 *   budget.
 */

export const PRICE_USER_AGENT =
  'SnagPriceCheck/1.0 (personal shopping app; one user-triggered request per check)'
export const ROBOTS_TOKEN = 'SnagPriceCheck'
export const PRICE_TIMEOUT_MS = 8000
export const PRICE_MAX_BYTES = 1_500_000
export const ROBOTS_MAX_BYTES = 64 * 1024

export type CheckFailureKind =
  | ExtractionFailureKind
  | 'invalid-url'
  | 'robots-disallowed'
  | 'blocked'
  | 'not-found'
  | 'http-error'
  | 'not-html'
  | 'timeout'
  | 'unreachable'
  | 'rate-limited'

export type CheckResult =
  | { ok: true; checkedUrl: string; price: Omit<ExtractedPrice, 'ok'> }
  | { ok: false; kind: CheckFailureKind; reason: string }

export interface CheckDeps {
  resolve: Resolver
  fetchOnce: FetchOnce
  allowedHosts: readonly string[] | null
}

const HTML_TYPE = /^(text\/html|application\/xhtml\+xml)\b/i
const TEXT_TYPE = /^text\/plain\b/i
const REDIRECTS = new Set([301, 302, 303, 307, 308])
const BLOCK_STATUSES = new Set([401, 403, 429, 503])
const CHALLENGE =
  /captcha|are you a robot|verify you are (a )?human|unusual traffic|access denied|bot detection|just a moment|checking your browser|datadome|perimeterx|px-captcha/i

const fail = (kind: CheckFailureKind, reason: string): CheckResult => ({
  ok: false,
  kind,
  reason,
})

class Stop extends Error {
  constructor(readonly result: CheckResult) {
    super(result.ok ? 'stop' : result.reason)
  }
}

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

interface Fetched {
  response: PageResponse
  finalUrl: URL
}

/**
 * One validated GET that follows at most `MAX_REDIRECTS` redirects, checking
 * every hop. `beforeFetch` runs for each address about to be requested (the
 * page's robots check hangs off it).
 */
async function safeGet(
  start: URL,
  deps: CheckDeps,
  deadline: number,
  options: FetchOptions,
  beforeFetch?: (url: URL) => Promise<void>,
): Promise<Fetched> {
  let url = start
  for (let hop = 0; hop <= MAX_REDIRECTS; hop++) {
    const host = url.hostname.toLowerCase().replace(/\.$/, '')
    let addresses: string[]
    try {
      addresses = await within(deps.resolve(host), deadline - Date.now())
    } catch (error) {
      throw new Stop(
        error instanceof Error && error.message === 'timeout'
          ? fail('timeout', 'The site took too long to answer.')
          : fail('unreachable', 'We could not find that site.'),
      )
    }
    if (addresses.length === 0 || !addresses.every(isPublicAddress)) {
      throw new Stop(
        fail(
          'invalid-url',
          'That site is not a public address, so it was not fetched.',
        ),
      )
    }
    await beforeFetch?.(url)
    const response = await within(
      deps.fetchOnce(url, addresses, deadline - Date.now(), options),
      deadline - Date.now(),
    )
    if (REDIRECTS.has(response.status) && response.location) {
      if (hop === MAX_REDIRECTS) {
        throw new Stop(fail('http-error', 'The link redirects too many times.'))
      }
      let next: string | null = null
      try {
        next = new URL(response.location, url).href
      } catch {
        // Falls through to validation, which rejects null.
      }
      const checked = validateTargetUrl(next, deps.allowedHosts)
      if (!checked.ok) throw new Stop(fail('invalid-url', checked.reason))
      url = checked.url
      continue
    }
    return { response, finalUrl: url }
  }
  throw new Stop(fail('http-error', 'The link redirects too many times.'))
}

/** Throws `Stop` unless robots.txt allows `url` for this app. */
async function assertRobotsAllow(
  url: URL,
  deps: CheckDeps,
  deadline: number,
  cache: Map<string, string | null>,
): Promise<void> {
  const origin = url.origin
  if (!cache.has(origin)) {
    const robotsUrl = new URL('/robots.txt', origin)
    let fetched: Fetched
    try {
      fetched = await safeGet(robotsUrl, deps, deadline, {
        userAgent: PRICE_USER_AGENT,
        accept: 'text/plain',
        allowedType: TEXT_TYPE,
        maxBytes: ROBOTS_MAX_BYTES,
      })
    } catch (error) {
      if (error instanceof Stop && error.result.ok === false) {
        const { kind } = error.result
        // A timeout or unreachable robots.txt means "could not check": refuse.
        if (
          kind === 'timeout' ||
          kind === 'unreachable' ||
          kind === 'http-error'
        ) {
          throw new Stop(
            fail(
              'robots-disallowed',
              "The site's robots.txt could not be read, so the page was not checked.",
            ),
          )
        }
        throw error
      }
      // Anything unexpected (a dropped connection, say) also means "not checked".
      throw new Stop(
        fail(
          'robots-disallowed',
          "The site's robots.txt could not be read, so the page was not checked.",
        ),
      )
    }
    const { status, body } = fetched.response
    if (BLOCK_STATUSES.has(status) && status !== 503) {
      throw new Stop(fail('blocked', 'The store blocked the request.'))
    }
    if (status >= 500 || status === 503) {
      throw new Stop(
        fail(
          'robots-disallowed',
          "The site's robots.txt could not be read, so the page was not checked.",
        ),
      )
    }
    // 2xx: the file. Other 4xx (404 and friends): no rules, everything allowed.
    cache.set(origin, status >= 200 && status < 300 ? body : null)
  }
  const robots = cache.get(origin) ?? ''
  if (
    !isAllowedByRobots(robots, ROBOTS_TOKEN, `${url.pathname}${url.search}`)
  ) {
    throw new Stop(
      fail(
        'robots-disallowed',
        "The store's robots.txt asks automated tools not to read this page, so Snag did not.",
      ),
    )
  }
}

export async function checkPrice(
  raw: string | null,
  deps: CheckDeps,
): Promise<CheckResult> {
  const deadline = Date.now() + PRICE_TIMEOUT_MS
  const first = validateTargetUrl(raw, deps.allowedHosts)
  if (!first.ok) return fail('invalid-url', first.reason)

  const robotsCache = new Map<string, string | null>()
  try {
    const { response, finalUrl } = await safeGet(
      first.url,
      deps,
      deadline,
      {
        userAgent: PRICE_USER_AGENT,
        accept: 'text/html,application/xhtml+xml',
        allowedType: HTML_TYPE,
        maxBytes: PRICE_MAX_BYTES,
      },
      (url) => assertRobotsAllow(url, deps, deadline, robotsCache),
    )

    if (BLOCK_STATUSES.has(response.status)) {
      return fail(
        'blocked',
        'The store blocked the request. Snag does not try to get around that.',
      )
    }
    if (response.status === 404 || response.status === 410) {
      return fail('not-found', 'The store says that page does not exist.')
    }
    if (response.status < 200 || response.status >= 300) {
      return fail(
        'http-error',
        `The store answered with an error (HTTP ${response.status}).`,
      )
    }
    if (!response.contentType || !HTML_TYPE.test(response.contentType)) {
      return fail('not-html', 'That link did not return a web page.')
    }

    // The variant in the owner's link, not wherever a redirect landed.
    const found = extractPrice(response.body, { pageUrl: first.url.href })
    if (found.ok) {
      return {
        ok: true,
        checkedUrl: finalUrl.href,
        price: {
          priceCents: found.priceCents,
          currency: found.currency,
          availability: found.availability,
          source: found.source,
          variant: found.variant,
          ...(found.listPriceCents !== undefined
            ? { listPriceCents: found.listPriceCents }
            : {}),
        },
      }
    }
    if (
      found.kind === 'no-price' &&
      CHALLENGE.test(response.body.slice(0, 20_000))
    ) {
      return fail(
        'blocked',
        'The store showed a captcha or bot check. Snag does not try to get around that.',
      )
    }
    return fail(found.kind, found.reason)
  } catch (error) {
    if (error instanceof Stop) return error.result
    return error instanceof Error && /timeout/i.test(error.message)
      ? fail('timeout', 'The site took too long to answer.')
      : fail('unreachable', 'We could not reach that site.')
  }
}
