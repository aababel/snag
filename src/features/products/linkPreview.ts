/**
 * Finds a product's picture through `/api/link-preview`, the one server-side
 * piece of Snag (see docs/ARCHITECTURE.md). Everything here fails quietly: when
 * the endpoint is missing (the local dev server answers with the app's own
 * page), blocked, or slow, the item simply keeps its letter tile.
 */

export type PreviewOutcome =
  { imageUrl: string } | { imageUrl: null; reason: string }

type FetchFn = (input: string, init?: RequestInit) => Promise<Response>

const UNAVAILABLE = 'The image finder is not available right now.'

function isHttps(value: string): boolean {
  try {
    return new URL(value).protocol === 'https:'
  } catch {
    return false
  }
}

export async function requestPreview(
  link: string,
  fetchFn: FetchFn = (input, init) => fetch(input, init),
): Promise<PreviewOutcome> {
  try {
    const response = await fetchFn(
      `/api/link-preview?url=${encodeURIComponent(link)}`,
      {
        method: 'GET',
        credentials: 'omit',
        headers: { Accept: 'application/json' },
      },
    )
    const type = response.headers.get('content-type') ?? ''
    if (!response.ok || !/json/i.test(type)) {
      return { imageUrl: null, reason: UNAVAILABLE }
    }
    const body: unknown = await response.json()
    if (typeof body !== 'object' || body === null || !('imageUrl' in body)) {
      return { imageUrl: null, reason: UNAVAILABLE }
    }
    const { imageUrl, reason } = body as { imageUrl: unknown; reason?: unknown }
    if (typeof imageUrl === 'string') {
      // Snag keeps https images only (backups reject anything else).
      return isHttps(imageUrl)
        ? { imageUrl }
        : {
            imageUrl: null,
            reason: 'That store only offers an image Snag cannot use.',
          }
    }
    return {
      imageUrl: null,
      reason: typeof reason === 'string' ? reason : 'No image was found.',
    }
  } catch {
    return { imageUrl: null, reason: UNAVAILABLE }
  }
}

export interface ImageFinder {
  /** Looks for the image of `link` for a product, once per product and link per session. */
  ask(productId: string, link: string): void
  /** Called with a found image; it decides whether and how to save it. */
  setHandler(
    handler: (productId: string, imageUrl: string, link: string) => void,
  ): void
  /** Forgets what was asked, as if the session had just started (used by tests). */
  reset(): void
}

/**
 * A small queue: at most `concurrency` requests at once, each product and link
 * asked about only once for as long as the finder lives (a session).
 */
export function createImageFinder({
  request,
  concurrency = 2,
}: {
  request: (
    link: string,
  ) => Promise<{ imageUrl: string | null; reason?: string }>
  concurrency?: number
}): ImageFinder {
  const tried = new Set<string>()
  const queue: { productId: string; link: string }[] = []
  let running = 0
  let handler:
    ((productId: string, imageUrl: string, link: string) => void) | null = null

  function pump() {
    while (running < concurrency && queue.length > 0) {
      const job = queue.shift()!
      running += 1
      request(job.link)
        .then((outcome) => {
          if (outcome.imageUrl)
            handler?.(job.productId, outcome.imageUrl, job.link)
        })
        .catch(() => {
          // Quiet by design: the letter tile stays.
        })
        .finally(() => {
          running -= 1
          pump()
        })
    }
  }

  return {
    ask(productId, link) {
      const key = `${productId}\n${link}`
      if (tried.has(key)) return
      tried.add(key)
      queue.push({ productId, link })
      pump()
    },
    setHandler(next) {
      handler = next
    },
    reset() {
      tried.clear()
      queue.length = 0
    },
  }
}

/** The app's one finder, shared by every screen. */
export const imageFinder = createImageFinder({
  request: (link) => requestPreview(link),
})
