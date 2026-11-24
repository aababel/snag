import { useLocation } from 'react-router'
import { SyncSection } from '../../sync/SyncSection'
import { PageHeader } from '../../shared/ui/PageHeader'
import { BudgetSettings } from './BudgetSettings'
import { DataTransfer } from './DataTransfer'
import { useTheme } from './ThemeProvider'
import { THEME_PREFERENCES, type ThemePreference } from './theme'

const LABELS: Record<ThemePreference, string> = {
  system: 'Match my device',
  light: 'Light',
  dark: 'Dark',
}

export function SettingsPage() {
  const { preference, setPreference, storageProblem } = useTheme()
  // "Set your budget" links here with #budget; put the cursor in that field.
  const focusBudget = useLocation().hash === '#budget'

  return (
    <>
      <PageHeader title="Settings" />
      <BudgetSettings focusBudget={focusBudget} />
      <SyncSection />
      <DataTransfer />
      <section aria-labelledby="appearance-heading" className="max-w-prose">
        <h2 id="appearance-heading" className="font-serif text-lg text-ink">
          Appearance
        </h2>
        <fieldset className="mt-3">
          <legend className="sr-only">Theme</legend>
          <div className="grid gap-2 sm:grid-cols-3">
            {THEME_PREFERENCES.map((option) => (
              <label
                key={option}
                className="flex min-h-touch cursor-pointer items-center gap-3 rounded-control border border-line-strong bg-surface px-3 text-sm has-checked:border-accent has-checked:text-accent has-focus-visible:outline-2 has-focus-visible:outline-offset-2 has-focus-visible:outline-accent"
              >
                <input
                  type="radio"
                  name="theme"
                  value={option}
                  checked={preference === option}
                  onChange={() => setPreference(option)}
                  className="accent-accent"
                />
                {LABELS[option]}
              </label>
            ))}
          </div>
        </fieldset>
        {storageProblem ? (
          <p role="status" className="mt-3 text-sm text-wait-fg">
            {storageProblem}
          </p>
        ) : null}
      </section>
    </>
  )
}
