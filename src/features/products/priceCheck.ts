import { z } from 'zod'
import type { PriceCheckOutcome } from '../../data/mutations'
import { MAX_CENTS } from '../../domain/money'
import { AVAILABILITY, PRICE_CHECK_FAILURES } from '../../domain/schema'

/**
 * The browser's side of `/api/check-price`. The response is untrusted input
 * (the endpoint may be missing, a proxy may answer with a page, a store's
 * words never reach us but the shape still must be checked), so it is
 * validated before anything is recorded.
 */

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

const successSchema = z.object({
  ok: z.literal(true),
  checkedUrl: z
    .string()
    .max(2048)
    .refine((v) => v.startsWith('https://'), 'https only'),
  price: z.object({
    priceCents: z.number().int().min(1).max(MAX_CENTS),
    currency: z.literal('USD'),
    availability: z.enum(AVAILABILITY),
    variant: z.enum(['matched', 'not-confirmed']),
  }),
})

const failureSchema = z.object({
  ok: z.literal(false),
  kind: z.enum(PRICE_CHECK_FAILURES),
  reason: z.string().trim().min(1).max(300),
})

const UNAVAILABLE: PriceCheckOutcome = {
  ok: false,
  kind: 'unavailable',
  reason:
    'Price checking is not available right now. It only works on the deployed site, and only when you are online.',
}

export async function requestPriceCheck(
  link: string,
  fetchFn: FetchFn = (input, init) => fetch(input, init),
): Promise<PriceCheckOutcome> {
  try {
    const response = await fetchFn(
      `/api/check-price?url=${encodeURIComponent(link)}`,
      {
        method: 'GET',
        credentials: 'omit',
        headers: { Accept: 'application/json' },
      },
    )
    // A missing endpoint (the plain dev server) answers with the app's own
    // HTML page, which is not JSON.
    if (!/json/i.test(response.headers.get('content-type') ?? '')) {
      return UNAVAILABLE
    }
    const body: unknown = await response.json()
    const failure = failureSchema.safeParse(body)
    if (failure.success) {
      return {
        ok: false,
        kind: failure.data.kind,
        reason: failure.data.reason,
      }
    }
    const success = successSchema.safeParse(body)
    if (success.success && response.ok) {
      return {
        ok: true,
        checkedUrl: success.data.checkedUrl,
        priceCents: success.data.price.priceCents,
        availability: success.data.price.availability,
        variant: success.data.price.variant,
      }
    }
    return UNAVAILABLE
  } catch {
    return UNAVAILABLE
  }
}

/** The wording shown for each failure, plus what to do about it. */
export function failureAdvice(kind: (typeof PRICE_CHECK_FAILURES)[number]) {
  switch (kind) {
    case 'blocked':
    case 'robots-disallowed':
      return 'This store does not let automatic checks read its pages, and Snag will not try to get around that.'
    case 'rate-limited':
      return 'Wait a minute, then try again.'
    case 'timeout':
    case 'unreachable':
    case 'http-error':
    case 'unavailable':
      return 'It may work if you try again later.'
    default:
      return 'This page does not give Snag a price it can read.'
  }
}
