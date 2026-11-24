import type { SupabaseClient } from '@supabase/supabase-js'

/**
 * The one place Snag reads its Supabase settings. Only the publishable key
 * (the public "anon" key, safe in the browser because row level security guards
 * every table) is ever used here. There is no secret or service key in the
 * client, and `src/sync/secretKey.test.ts` fails the build if one appears.
 *
 * With either variable missing, Snag is simply local-only.
 */

export interface SupabaseConfig {
  url: string
  publishableKey: string
}

type Env = Record<string, string | boolean | undefined>

export function readSupabaseConfig(
  env: Env = import.meta.env as unknown as Env,
): SupabaseConfig | null {
  const url =
    typeof env.VITE_SUPABASE_URL === 'string'
      ? env.VITE_SUPABASE_URL.trim()
      : ''
  const key =
    typeof env.VITE_SUPABASE_PUBLISHABLE_KEY === 'string'
      ? env.VITE_SUPABASE_PUBLISHABLE_KEY.trim()
      : ''
  if (!url || !key) return null
  try {
    const parsed = new URL(url)
    const local =
      parsed.hostname === 'localhost' || parsed.hostname === '127.0.0.1'
    if (
      parsed.protocol !== 'https:' &&
      !(local && parsed.protocol === 'http:')
    ) {
      return null
    }
  } catch {
    return null
  }
  return { url, publishableKey: key }
}

let cached: Promise<SupabaseClient> | null = null

/** Loads the library only when sync is configured, so local-only use never pays for it. */
export function getSupabaseClient(
  config: SupabaseConfig,
): Promise<SupabaseClient> {
  cached ??= import('@supabase/supabase-js').then(({ createClient }) =>
    createClient(config.url, config.publishableKey, {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
        // The magic link brings the visitor back with a session in the address.
        detectSessionInUrl: true,
        flowType: 'implicit',
      },
    }),
  )
  return cached
}
