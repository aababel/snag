import {
  nodeFetchOnce,
  nodeResolve,
  parseAllowedHosts,
} from './_lib/linkPreview.js'
import {
  checkPrice,
  type CheckDeps,
  type CheckResult,
} from './_lib/priceCheck.js'
import { createRateLimiter, type RateLimiter } from './_lib/rateLimit.js'

/**
 * GET /api/check-price?url=<product page>
 *   -> { ok: true, checkedUrl, price: { priceCents, currency, availability, source, variant, listPriceCents? } }
 *    | { ok: false, kind, reason }
 *
 * Public and unauthenticated, like /api/link-preview; see `_lib/priceCheck.ts`
 * for the SSRF defences, robots.txt handling and no-workaround rules. Typed
 * outcomes (including "the store blocked it") answer 200; bad input answers
 * 400; too many requests from one address answer 429. Never cached: a price
 * check is only useful fresh.
 */

function json(
  body: CheckResult,
  status: number,
  extra: Record<string, string> = {},
) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': 'no-store',
      'X-Content-Type-Options': 'nosniff',
      ...extra,
    },
  })
}

function clientKey(request: Request): string {
  const forwarded = request.headers.get('x-forwarded-for')
  return forwarded?.split(',')[0]?.trim() || 'unknown'
}

export async function handleCheckPrice(
  request: Request,
  deps: CheckDeps,
  limiter: RateLimiter,
): Promise<Response> {
  if (request.method !== 'GET') {
    return json({ ok: false, kind: 'invalid-url', reason: 'Use GET.' }, 405, {
      Allow: 'GET',
    })
  }
  if (!limiter.allow(clientKey(request))) {
    return json(
      {
        ok: false,
        kind: 'rate-limited',
        reason: 'Too many price checks in a row. Wait a minute and try again.',
      },
      429,
      { 'Retry-After': '60' },
    )
  }
  const target = new URL(request.url).searchParams.get('url')
  const result = await checkPrice(target, deps)
  return json(result, !result.ok && result.kind === 'invalid-url' ? 400 : 200)
}

// Ten checks a minute per address: enough for "Check all" on a list of a few
// items (the app waits between them) and far below anything abusive.
const limiter = createRateLimiter({ limit: 10, windowMs: 60_000 })

export function GET(request: Request): Promise<Response> {
  return handleCheckPrice(
    request,
    {
      resolve: nodeResolve,
      fetchOnce: nodeFetchOnce,
      allowedHosts: parseAllowedHosts(process.env.PRICE_CHECK_ALLOWED_HOSTS),
    },
    limiter,
  )
}
