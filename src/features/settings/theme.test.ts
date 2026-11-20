import { parseThemePreference, resolveTheme } from './theme'

describe('parseThemePreference', () => {
  it.each(['system', 'light', 'dark'])('accepts %s', (value) => {
    expect(parseThemePreference(value)).toEqual({ ok: true, value })
  })

  it.each([undefined, null, 'sepia', 3, {}])('rejects %j', (value) => {
    expect(parseThemePreference(value).ok).toBe(false)
  })
})

describe('resolveTheme', () => {
  it('follows the system when the preference is system', () => {
    expect(resolveTheme('system', true)).toBe('dark')
    expect(resolveTheme('system', false)).toBe('light')
  })

  it('ignores the system when the user chose a theme', () => {
    expect(resolveTheme('light', true)).toBe('light')
    expect(resolveTheme('dark', false)).toBe('dark')
  })
})
