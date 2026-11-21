import { ExternalLink, Plus } from 'lucide-react'
import { Link } from 'react-router'
import type { Product } from '../../domain'

/**
 * Returns `value` unchanged when it is an absolute http(s) link, else null.
 * Saved data is validated already; this is the last gate before an href, so a
 * `javascript:` or `data:` value can never become a link.
 */
export function safeHttpUrl(value: string | undefined): string | null {
  if (!value) return null
  try {
    const { protocol } = new URL(value)
    return protocol === 'https:' || protocol === 'http:' ? value : null
  } catch {
    return null
  }
}

/** The retailer name, or the site's name when only a link was saved. */
export function retailerLabel(product: Product): string {
  if (product.retailer) return product.retailer
  const url = safeHttpUrl(product.url)
  if (url) return new URL(url).hostname.replace(/^www\./, '')
  return 'the retailer'
}

const base =
  'inline-flex min-h-touch max-w-full items-center gap-2 text-sm underline underline-offset-4'

/**
 * A link to the product's listing on the retailer's site, or a quiet prompt to
 * add one. Never nest this inside another link.
 */
export function ProductLink({ product }: { product: Product }) {
  const url = safeHttpUrl(product.url)
  if (url) {
    return (
      <a
        href={url}
        target="_blank"
        rel="noopener noreferrer"
        // Starts with the visible text so the name still contains the label.
        aria-label={`View at ${retailerLabel(product)} for ${product.name} (opens in a new tab)`}
        className={`${base} text-accent`}
      >
        <span className="min-w-0 break-words">
          View at {retailerLabel(product)}
        </span>
        <ExternalLink aria-hidden="true" size={16} className="shrink-0" />
      </a>
    )
  }
  return (
    <Link
      to={`/lists/${product.listId}/products/${product.id}/edit`}
      className={`${base} text-muted`}
      aria-label={`Add link for ${product.name}`}
    >
      <Plus aria-hidden="true" size={16} className="shrink-0" />
      Add link
    </Link>
  )
}
