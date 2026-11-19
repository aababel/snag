import { hasKind, newId } from './ids'

describe('newId', () => {
  it('prefixes the entity kind', () => {
    expect(newId('product', () => 'abc')).toBe('product_abc')
  })

  it('generates distinct ids by default', () => {
    const ids = new Set(Array.from({ length: 200 }, () => newId('task')))
    expect(ids.size).toBe(200)
    for (const id of ids) expect(hasKind(id, 'task')).toBe(true)
  })

  it('falls back when randomUUID is unavailable', () => {
    const original = globalThis.crypto.randomUUID
    Object.defineProperty(globalThis.crypto, 'randomUUID', {
      value: undefined,
      configurable: true,
    })
    try {
      const id = newId('list')
      expect(id).toMatch(/^list_[0-9a-f]{32}$/)
    } finally {
      Object.defineProperty(globalThis.crypto, 'randomUUID', {
        value: original,
        configurable: true,
      })
    }
  })
})

describe('hasKind', () => {
  it('checks the prefix and requires a body', () => {
    expect(hasKind('list_1', 'list')).toBe(true)
    expect(hasKind('list_', 'list')).toBe(false)
    expect(hasKind('product_1', 'list')).toBe(false)
  })
})
