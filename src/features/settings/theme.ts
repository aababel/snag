import { err, ok, type Result } from '../../shared/storage'

export type ThemePreference = 'system' | 'light' | 'dark'
export type ResolvedTheme = 'light' | 'dark'

export const THEME_KEY = 'theme'
export const THEME_PREFERENCES: readonly ThemePreference[] = [
  'system',
  'light',
  'dark',
]

export function parseThemePreference(
  input: unknown,
): Result<ThemePreference, string> {
  return THEME_PREFERENCES.includes(input as ThemePreference)
    ? ok(input as ThemePreference)
    : err('Theme must be "system", "light", or "dark"')
}

export function resolveTheme(
  preference: ThemePreference,
  systemPrefersDark: boolean,
): ResolvedTheme {
  if (preference === 'system') return systemPrefersDark ? 'dark' : 'light'
  return preference
}
