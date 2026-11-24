export type EntityKind =
  'list' | 'product' | 'observation' | 'check' | 'purchase' | 'task'

/** Returns a fresh unique token each call; injectable so tests are deterministic. */
export type TokenSource = () => string

function randomToken(): string {
  const { crypto } = globalThis
  if (typeof crypto.randomUUID === 'function') return crypto.randomUUID()
  // Non-secure contexts can lack randomUUID; getRandomValues is still there.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  return Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('')
}

/** Stable, unique, human-skimmable id such as `product_3f2a...`. */
export function newId(
  kind: EntityKind,
  token: TokenSource = randomToken,
): string {
  return `${kind}_${token()}`
}

export function hasKind(id: string, kind: EntityKind): boolean {
  return id.startsWith(`${kind}_`) && id.length > kind.length + 1
}
