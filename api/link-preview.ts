import {
  getPreview,
  nodeFetchOnce,
  nodeResolve,
  parseAllowedHosts,
  validateTargetUrl,
  type Deps,
  type PreviewResult,
} from './_lib/linkPreview.js'

/**
 * GET /api/link-preview?url=<product page>  ->  { imageUrl: string | null, reason?: string }
 *
 * Public and unauthenticated, so see `_lib/linkPreview.ts` for the SSRF
 * defences. Only GET is exported; Vercel answers every other method with 405.
 */

const ONE_DAY = 60 * 60 * 24

function json(body: PreviewResult, status: number, cache: string): Response {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'Content-Type': 'application/json; charset=utf-8',
      'Cache-Control': cache,
      'X-Content-Type-Options': 'nosniff',
    },
  })
}

export async function handleLinkPreview(
  request: Request,
  deps: Deps,
): Promise<Response> {
  if (request.method !== 'GET') {
    return new Response(
      JSON.stringify({ imageUrl: null, reason: 'Use GET.' }),
      {
        status: 405,
        headers: {
          Allow: 'GET',
          'Content-Type': 'application/json; charset=utf-8',
        },
      },
    )
  }
  const target = new URL(request.url).searchParams.get('url')
  const checked = validateTargetUrl(target, deps.allowedHosts)
  if (!checked.ok) {
    return json({ imageUrl: null, reason: checked.reason }, 400, 'no-store')
  }
  const result = await getPreview(target, deps)
  // A found image is stable for a day. A miss is cached briefly so a blocked
  // store is not asked again and again.
  return json(
    result,
    200,
    result.imageUrl
      ? `public, max-age=${ONE_DAY}, s-maxage=${ONE_DAY}`
      : 'public, max-age=300, s-maxage=300',
  )
}

export function GET(request: Request): Promise<Response> {
  return handleLinkPreview(request, {
    resolve: nodeResolve,
    fetchOnce: nodeFetchOnce,
    allowedHosts: parseAllowedHosts(process.env.LINK_PREVIEW_ALLOWED_HOSTS),
  })
}
