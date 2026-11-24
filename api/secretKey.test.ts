// @vitest-environment node
import { existsSync, readdirSync, readFileSync, statSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..')

// The browser must never hold a secret (service role) key. The patterns are
// built from pieces so this file does not contain them itself.
const SECRET_PATTERNS = [
  new RegExp(`sb_${'secret'}_`),
  new RegExp(`service${'_'}role`, 'i'),
  new RegExp(`SUPABASE_${'SECRET'}`, 'i'),
  new RegExp(`SUPABASE_${'SERVICE'}`, 'i'),
]
// supabase-js itself contains the bare prefix text (it recognises key types),
// so in the built bundle only an actual key value counts: the prefix followed
// by a long token.
const BUNDLE_PATTERNS = [
  new RegExp(`sb_${'secret'}_[A-Za-z0-9_-]{16,}`),
  ...SECRET_PATTERNS.slice(1),
]

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((name) => {
    const path = join(dir, name)
    return statSync(path).isDirectory() ? files(path) : [path]
  })
}

describe('no secret key in the client', () => {
  it('appears nowhere in src/', () => {
    const offenders = files(join(ROOT, 'src'))
      .filter((f) => /\.(ts|tsx|css|html)$/.test(f))
      .filter((f) =>
        SECRET_PATTERNS.some((re) => re.test(readFileSync(f, 'utf8'))),
      )
    expect(offenders).toEqual([])
  })

  it('appears nowhere in index.html or the built client bundle when one exists', () => {
    const targets = [
      join(ROOT, 'index.html'),
      ...(existsSync(join(ROOT, 'dist')) ? files(join(ROOT, 'dist')) : []),
    ]
    const offenders = targets
      .filter((f) => /\.(js|css|html|map)$/.test(f))
      .filter((f) =>
        BUNDLE_PATTERNS.some((re) => re.test(readFileSync(f, 'utf8'))),
      )
    expect(offenders).toEqual([])
  })

  it('the bundle pattern does catch a real-looking key', () => {
    const fake = `sb_${'secret'}_` + 'a'.repeat(32)
    expect(BUNDLE_PATTERNS.some((re) => re.test(fake))).toBe(true)
    expect(
      BUNDLE_PATTERNS.some((re) => re.test('e.startsWith(`sb_secret_`)')),
    ).toBe(false)
  })
})
