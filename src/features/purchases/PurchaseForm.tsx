import { useState, type FormEvent } from 'react'
import { useData } from '../../data/DataProvider'
import { recordPurchase } from '../../data/mutations'
import { toIsoDate } from '../../domain/dates'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/Field'
import {
  parsePurchaseForm,
  type FieldErrors,
  type PurchaseFormValues,
} from '../products/formParsing'

export function PurchaseForm({
  productId,
  initialItem,
  initialRetailer,
  onDone,
}: {
  productId: string
  /** Pre-filled price text, for example the last price you saw. */
  initialItem: string
  initialRetailer: string
  onDone: () => void
}) {
  const { commit } = useData()
  const today = toIsoDate(new Date())
  const [values, setValues] = useState<PurchaseFormValues>({
    item: initialItem,
    purchasedOn: today,
    discount: '',
    tax: '',
    shipping: '',
    returnDeadline: '',
    retailer: initialRetailer,
    note: '',
  })
  const [errors, setErrors] = useState<FieldErrors<keyof PurchaseFormValues>>(
    {},
  )
  const [formError, setFormError] = useState<string | null>(null)

  const set =
    (field: keyof PurchaseFormValues) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [field]: e.target.value }))

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = parsePurchaseForm(values, today)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      setFormError(null)
      return
    }
    setErrors({})
    const result = await commit(recordPurchase(productId, parsed.value))
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone()
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid max-w-prose gap-4 rounded-card border border-line bg-surface p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <TextField
          label="Item price you paid"
          inputMode="decimal"
          value={values.item}
          onChange={set('item')}
          error={errors.item}
        />
        <TextField
          label="Date you bought it"
          type="date"
          value={values.purchasedOn}
          onChange={set('purchasedOn')}
          error={errors.purchasedOn}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-3">
        <TextField
          label="Discount"
          hint="Optional"
          inputMode="decimal"
          value={values.discount}
          onChange={set('discount')}
          error={errors.discount}
        />
        <TextField
          label="Tax"
          hint="Blank if unknown"
          inputMode="decimal"
          value={values.tax}
          onChange={set('tax')}
          error={errors.tax}
        />
        <TextField
          label="Shipping"
          hint="Blank if unknown"
          inputMode="decimal"
          value={values.shipping}
          onChange={set('shipping')}
          error={errors.shipping}
        />
      </div>
      <p className="-mt-2 text-xs text-muted">
        Snag never estimates tax or shipping. Leave them blank until you know
        them.
      </p>
      <TextField
        label="Return deadline"
        hint="Optional"
        type="date"
        value={values.returnDeadline}
        onChange={set('returnDeadline')}
        error={errors.returnDeadline}
      />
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
      <div className="flex flex-wrap gap-3">
        <Button type="submit">Record purchase</Button>
        <Button variant="secondary" onClick={onDone}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
