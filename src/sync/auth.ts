import type { SupabaseClient } from '@supabase/supabase-js'
import { err, ok, type Result } from '../shared/storage/result'

export interface AuthUser {
  id: string
  email: string | null
}

/**
 * Sign-in by email: a magic link (or the 6 digit code from the same email).
 * No password is ever typed, stored or sent by Snag, and the session lives in
 * the library's own storage; Snag never reads or logs the tokens.
 */
export interface AuthApi {
  getUser(): Promise<AuthUser | null>
  onChange(callback: (user: AuthUser | null) => void): () => void
  sendLink(email: string): Promise<Result<void, string>>
  verifyCode(email: string, code: string): Promise<Result<void, string>>
  signOut(): Promise<Result<void, string>>
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

export function isEmail(value: string): boolean {
  return EMAIL.test(value.trim()) && value.length <= 254
}

function user(
  u: { id: string; email?: string | undefined } | null | undefined,
): AuthUser | null {
  return u ? { id: u.id, email: u.email ?? null } : null
}

function words(error: { message?: string } | null): string {
  const message = error?.message ?? ''
  if (/rate limit|too many|seconds/i.test(message)) {
    return 'Too many emails were requested. Wait a minute and try again.'
  }
  if (/expired|invalid/i.test(message)) {
    return 'That code did not work. It may have expired; request a new email.'
  }
  if (/fetch|network/i.test(message)) return 'You appear to be offline.'
  return 'Something went wrong. Try again in a moment.'
}

export function createAuthApi(client: SupabaseClient): AuthApi {
  return {
    async getUser() {
      const { data } = await client.auth.getSession()
      return user(data.session?.user)
    },
    onChange(callback) {
      const { data } = client.auth.onAuthStateChange((_event, session) => {
        callback(user(session?.user))
      })
      return () => data.subscription.unsubscribe()
    },
    async sendLink(email) {
      if (!isEmail(email)) return err('Enter a valid email address.')
      const { error } = await client.auth.signInWithOtp({
        email: email.trim(),
        options: { emailRedirectTo: window.location.origin },
      })
      return error ? err(words(error)) : ok(undefined)
    },
    async verifyCode(email, code) {
      if (!/^\d{6,8}$/.test(code.trim()))
        return err('Enter the 6 digit code from the email.')
      const { error } = await client.auth.verifyOtp({
        email: email.trim(),
        token: code.trim(),
        type: 'email',
      })
      return error ? err(words(error)) : ok(undefined)
    },
    async signOut() {
      // Local scope: this device only. Local data is left exactly as it is.
      const { error } = await client.auth.signOut({ scope: 'local' })
      return error ? err('Could not sign out. Try again.') : ok(undefined)
    },
  }
}
