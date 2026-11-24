import { createMemoryAdapter } from '../shared/storage'
import { createAuthApi, isEmail } from './auth'
import { createMetaStore } from './meta'
import { emptyMeta } from './plan'
import { readSupabaseConfig } from './supabaseClient'

describe('readSupabaseConfig', () => {
  const key = 'sb_publishable_test'
  it('is not configured when a variable is missing, empty or blank', () => {
    expect(readSupabaseConfig({})).toBeNull()
    expect(
      readSupabaseConfig({ VITE_SUPABASE_URL: 'https://x.supabase.co' }),
    ).toBeNull()
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: '',
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      }),
    ).toBeNull()
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'https://x.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: '  ',
      }),
    ).toBeNull()
  })
  it('accepts https (and http only for localhost) and trims', () => {
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: ' https://x.supabase.co ',
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      }),
    ).toEqual({ url: 'https://x.supabase.co', publishableKey: key })
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'http://localhost:54321',
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      }),
    ).not.toBeNull()
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'http://x.supabase.co',
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      }),
    ).toBeNull()
    expect(
      readSupabaseConfig({
        VITE_SUPABASE_URL: 'not a url',
        VITE_SUPABASE_PUBLISHABLE_KEY: key,
      }),
    ).toBeNull()
  })
  it('the test environment is local-only even if .env.local is present', () => {
    expect(readSupabaseConfig()).toBeNull()
  })
})

describe('createMetaStore', () => {
  it('saves per account, loads back, trims old conflicts, and clears', async () => {
    const store = createMetaStore(createMemoryAdapter())
    expect(await store.load('a')).toEqual({ ok: true, value: null })
    const meta = {
      ...emptyMeta('a'),
      conflicts: Array.from({ length: 40 }, (_, i) => ({
        key: `k${i}`,
        table: 'lists' as const,
        at: 'x',
        kept: 'cloud' as const,
        summary: 's',
        discarded: null,
      })),
    }
    await store.save(meta)
    const loaded = await store.load('a')
    expect(loaded.ok && loaded.value?.conflicts).toHaveLength(25)
    expect(await store.load('b')).toEqual({ ok: true, value: null })
    await store.clear('a')
    expect(await store.load('a')).toEqual({ ok: true, value: null })
  })

  it('treats unreadable or foreign notes as "never synced" rather than failing', async () => {
    const adapter = createMemoryAdapter()
    const store = createMetaStore(adapter)
    await adapter.set('snag:syncmeta:a', '{oops')
    expect(await store.load('a')).toEqual({ ok: true, value: null })
    await adapter.set(
      'snag:syncmeta:a',
      JSON.stringify({ ...emptyMeta('someone-else') }),
    )
    expect(await store.load('a')).toEqual({ ok: true, value: null })
  })
})

describe('createAuthApi', () => {
  function client(
    over: { otp?: unknown; verify?: unknown; out?: unknown } = {},
  ) {
    const calls: Record<string, unknown[]> = {}
    const record = (name: string, value: unknown) => {
      ;(calls[name] ??= []).push(value)
    }
    const c = {
      auth: {
        getSession: async () => ({
          data: { session: { user: { id: 'u1', email: 'a@b.co' } } },
        }),
        onAuthStateChange: (cb: (e: string, s: unknown) => void) => {
          cb('SIGNED_IN', { user: { id: 'u1', email: 'a@b.co' } })
          return {
            data: {
              subscription: { unsubscribe: () => record('unsub', true) },
            },
          }
        },
        signInWithOtp: async (a: unknown) => {
          record('otp', a)
          return { error: over.otp ?? null }
        },
        verifyOtp: async (a: unknown) => {
          record('verify', a)
          return { error: over.verify ?? null }
        },
        signOut: async (a: unknown) => {
          record('out', a)
          return { error: over.out ?? null }
        },
      },
    }
    return { c: c as never, calls }
  }

  it('validates emails before sending anything', async () => {
    const { c, calls } = client()
    expect(isEmail('a@b.co')).toBe(true)
    expect(isEmail('nope')).toBe(false)
    expect(await createAuthApi(c).sendLink('nope')).toMatchObject({ ok: false })
    expect(calls.otp).toBeUndefined()
    expect(await createAuthApi(c).sendLink(' a@b.co ')).toEqual({
      ok: true,
      value: undefined,
    })
    expect(calls.otp?.[0]).toMatchObject({
      email: 'a@b.co',
      options: { emailRedirectTo: window.location.origin },
    })
  })

  it('reads the user, reports changes, and signs out on this device only', async () => {
    const { c, calls } = client()
    const api = createAuthApi(c)
    expect(await api.getUser()).toEqual({ id: 'u1', email: 'a@b.co' })
    const seen: unknown[] = []
    const off = api.onChange((u) => seen.push(u))
    expect(seen).toEqual([{ id: 'u1', email: 'a@b.co' }])
    off()
    expect(calls.unsub).toHaveLength(1)
    await api.signOut()
    expect(calls.out?.[0]).toEqual({ scope: 'local' })
  })

  it('turns library errors into plain words, never raw messages', async () => {
    const limited = createAuthApi(
      client({ otp: { message: 'email rate limit exceeded' } }).c,
    )
    expect(await limited.sendLink('a@b.co')).toEqual({
      ok: false,
      error: expect.stringMatching(/Wait a minute/),
    })
    const bad = createAuthApi(
      client({ verify: { message: 'Token has expired or is invalid' } }).c,
    )
    expect(await bad.verifyCode('a@b.co', '123456')).toEqual({
      ok: false,
      error: expect.stringMatching(/did not work/),
    })
    expect(await bad.verifyCode('a@b.co', 'abc')).toMatchObject({ ok: false })
  })
})
