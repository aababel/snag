import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useStore } from '../../app/StorageContext'
import {
  parseThemePreference,
  resolveTheme,
  THEME_KEY,
  type ResolvedTheme,
  type ThemePreference,
} from './theme'

interface ThemeContextValue {
  preference: ThemePreference
  resolved: ResolvedTheme
  setPreference: (preference: ThemePreference) => void
  /** Set when the choice could not be read or saved; the theme still works. */
  storageProblem: string | null
}

const ThemeContext = createContext<ThemeContextValue | null>(null)

const DARK_QUERY = '(prefers-color-scheme: dark)'

function systemPrefersDark(): boolean {
  return (
    typeof window.matchMedia === 'function' &&
    window.matchMedia(DARK_QUERY).matches
  )
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  const store = useStore()
  const [preference, setPreferenceState] = useState<ThemePreference>('system')
  const [systemDark, setSystemDark] = useState(systemPrefersDark)
  const [storageProblem, setStorageProblem] = useState<string | null>(null)
  // Stops a slow initial read from overwriting a choice made in the meantime.
  const chosenByUser = useRef(false)

  useEffect(() => {
    let cancelled = false
    void store.read(THEME_KEY, parseThemePreference).then((result) => {
      if (cancelled || chosenByUser.current) return
      if (!result.ok) {
        setStorageProblem(
          'Your saved theme could not be read, so Snag is following your device.',
        )
        return
      }
      if (result.value) setPreferenceState(result.value)
    })
    return () => {
      cancelled = true
    }
  }, [store])

  useEffect(() => {
    if (typeof window.matchMedia !== 'function') return
    const query = window.matchMedia(DARK_QUERY)
    const onChange = () => setSystemDark(query.matches)
    query.addEventListener('change', onChange)
    return () => query.removeEventListener('change', onChange)
  }, [])

  const resolved = resolveTheme(preference, systemDark)
  useEffect(() => {
    document.documentElement.dataset.theme = resolved
  }, [resolved])

  const setPreference = useCallback(
    (next: ThemePreference) => {
      chosenByUser.current = true
      setPreferenceState(next)
      void store.write(THEME_KEY, next).then((result) => {
        setStorageProblem(
          result.ok
            ? null
            : "This browser can't save your theme choice, so it will reset when you reload.",
        )
      })
    },
    [store],
  )

  const value = useMemo(
    () => ({ preference, resolved, setPreference, storageProblem }),
    [preference, resolved, setPreference, storageProblem],
  )
  return <ThemeContext value={value}>{children}</ThemeContext>
}

export function useTheme(): ThemeContextValue {
  const value = useContext(ThemeContext)
  if (!value) throw new Error('useTheme must be used inside ThemeProvider')
  return value
}
