import { useState, type FormEvent } from 'react'
import { addObservation } from '../../data/mutations'
import { useData } from '../../data/DataProvider'
import { toIsoDate } from '../../domain/dates'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/Field'
import {
  parseObservationForm,
  type FieldErrors,
  type ObservationFormValues,
} from './formParsing'

export function ObservationForm({ productId }: { productId: string }) {
  const { commit } = useData()
  const today = toIsoDate(new Date())
  const [values, setValues] = useState<ObservationFormValues>({
    price: '',
    observedOn: today,
    retailer: '',
    note: '',
  })
  const [errors, setErrors] = useState<
    FieldErrors<keyof ObservationFormValues>
  >({})
  const [formError, setFormError] = useState<string | null>(null)
  const [saved, setSaved] = useState(false)

  const set =
    (field: keyof ObservationFormValues) =>
    (e: React.ChangeEvent<HTMLInputElement>) => {
      setSaved(false)
      setValues((v) => ({ ...v, [field]: e.target.value }))
    }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    setSaved(false)
    const parsed = parseObservationForm(values, today)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      setFormError(null)
      return
    }
    setErrors({})
    const result = await commit(addObservation({ productId, ...parsed.value }))
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    setFormError(null)
    setSaved(true)
    setValues((v) => ({ ...v, price: '', retailer: '', note: '' }))
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid max-w-prose gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Price you saw"
          inputMode="decimal"
          value={values.price}
          onChange={set('price')}
          error={errors.price}
        />
        <TextField
          label="Date you saw it"
          type="date"
          max={today}
          value={values.observedOn}
          onChange={set('observedOn')}
          error={errors.observedOn}
        />
      </div>
      <TextField
        label="Retailer"
        hint="Optional"
        value={values.retailer}
        onChange={set('retailer')}
      />
      <TextField
        label="Note"
        hint="Optional"
        value={values.note}
        onChange={set('note')}
      />
      {formError ? (
        <p role="alert" className="text-sm text-wait-fg">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-wrap items-center gap-3">
        <Button type="submit">Save price</Button>
        {saved ? (
          <p role="status" className="text-sm text-buy-fg">
            Price saved.
          </p>
        ) : null}
      </div>
    </form>
  )
}
