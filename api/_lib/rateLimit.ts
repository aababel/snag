/**
 * A fixed-window limiter, per key (the caller's address). State lives in the
 * function instance's memory, so it is a best-effort brake against a loop or a
 * stray script, not a guarantee: separate instances count separately and a
 * cold start forgets. A real limit would need shared storage, which Snag does
 * not have (see docs/DECISIONS.md).
 */
export interface RateLimiter {
  /** True when the call is allowed; false when the key is over its limit. */
  allow(key: string): boolean
}

export function createRateLimiter({
  limit,
  windowMs,
  now = Date.now,
  maxKeys = 1000,
}: {
  limit: number
  windowMs: number
  now?: () => number
  maxKeys?: number
}): RateLimiter {
  const windows = new Map<string, { start: number; count: number }>()
  return {
    allow(key) {
      const t = now()
      const current = windows.get(key)
      if (!current || t - current.start >= windowMs) {
        if (windows.size >= maxKeys) {
          // Drop expired windows; if still full, forget the oldest.
          for (const [k, w] of windows) {
            if (t - w.start >= windowMs) windows.delete(k)
          }
          if (windows.size >= maxKeys) {
            const oldest = windows.keys().next().value
            if (oldest !== undefined) windows.delete(oldest)
          }
        }
        windows.set(key, { start: t, count: 1 })
        return true
      }
      current.count += 1
      return current.count <= limit
    },
  }
}
