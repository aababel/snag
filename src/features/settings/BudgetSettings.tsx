import { useState, type FormEvent } from 'react'
import { useData } from '../../data/DataProvider'
import { setBudget, setConsiderMargin } from '../../data/mutations'
import { formatMoneyInput, parseMoney } from '../../domain/money'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/Field'

export function BudgetSettings() {
  const { data, commit } = useData()
  const { budgetCents, considerMarginPercent } = data.settings
  const [budget, setBudgetText] = useState(
    budgetCents === null ? '' : formatMoneyInput(budgetCents),
  )
  const [margin, setMargin] = useState(String(considerMarginPercent))
  const [errors, setErrors] = useState<{ budget?: string; margin?: string }>({})
  const [message, setMessage] = useState<string | null>(null)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setMessage(null)
    const next: typeof errors = {}

    let budgetValue: number | null = null
    if (budget.trim() !== '') {
      const parsed = parseMoney(budget)
      if (parsed.ok) budgetValue = parsed.value
      else next.budget = parsed.error
    }
    const marginValue = Number(margin)
    if (
      margin.trim() === '' ||
      !Number.isInteger(marginValue) ||
      marginValue < 0 ||
      marginValue > 100
    ) {
      next.margin = 'Enter a whole number from 0 to 100.'
    }
    setErrors(next)
    if (Object.keys(next).length > 0) return

    const first = await commit(setBudget(budgetValue))
    const second = first.ok
      ? await commit(setConsiderMargin(marginValue))
      : first
    setMessage(second.ok ? 'Saved.' : second.error)
  }

  return (
    <section
      aria-labelledby="budget-settings-heading"
      className="mb-10 max-w-prose"
    >
      <h2 id="budget-settings-heading" className="font-serif text-lg text-ink">
        Budget and recommendations
      </h2>
      <form onSubmit={handleSubmit} noValidate className="mt-3 grid gap-4">
        <TextField
          label="Total budget"
          hint="Optional. Leave blank if you do not have one; Snag will not make one up."
          inputMode="decimal"
          value={budget}
          onChange={(e) => setBudgetText(e.target.value)}
          error={errors.budget}
        />
        <TextField
          label="How far above target is still worth considering (%)"
          hint="A price up to this much over your target shows as Consider. Each item can override it."
          inputMode="numeric"
          value={margin}
          onChange={(e) => setMargin(e.target.value)}
          error={errors.margin}
        />
        <div className="flex flex-wrap items-center gap-3">
          <Button type="submit">Save settings</Button>
          {message ? (
            <p role="status" className="text-sm text-muted">
              {message}
            </p>
          ) : null}
        </div>
      </form>
    </section>
  )
}
