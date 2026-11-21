import { useState } from 'react'

const SIZES = {
  sm: 'size-16 text-lg',
  lg: 'size-20 text-xl',
} as const

/**
 * Shows the product photo if the person gave a link and it loads; otherwise a
 * quiet monogram tile. Snag never fetches retailer images itself.
 */
export function ProductImage({
  name,
  imageUrl,
  size = 'sm',
}: {
  name: string
  imageUrl?: string
  size?: keyof typeof SIZES
}) {
  const [failedUrl, setFailedUrl] = useState<string | null>(null)
  const showImage = imageUrl !== undefined && failedUrl !== imageUrl
  const frame = `${SIZES[size]} shrink-0 rounded-control border border-line bg-paper`

  if (showImage) {
    return (
      <img
        src={imageUrl}
        alt={name}
        loading="lazy"
        decoding="async"
        referrerPolicy="no-referrer"
        onError={() => setFailedUrl(imageUrl)}
        className={`${frame} aspect-square object-cover`}
      />
    )
  }
  return (
    <span
      aria-hidden="true"
      className={`${frame} flex items-center justify-center font-serif text-muted`}
    >
      {name.trim().charAt(0).toUpperCase()}
    </span>
  )
}
