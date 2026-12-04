import { useState, type FormEvent } from 'react'
import { formatMoney, parseMoney, type Cents } from '../../domain/money'
import { useData } from '../../data/DataProvider'
import { editPurchase, recordPurchase } from '../../data/mutations'
import { useToday } from '../../shared/hooks/useToday'
import { Button } from '../../shared/ui/Button'
import { TextField } from '../../shared/ui/Field'
import type { Purchase } from '../../domain'
import {
  formValuesFromPurchase,
  parsePurchaseForm,
  type FieldErrors,
  type PurchaseFormValues,
} from '../products/formParsing'

import { describeSavings } from './savingsText'

export function PurchaseForm({
  productId,
  referenceCents,
  initialRetailer = '',
  purchase,
  onDone,
}: {
  productId: string
  /** Shown as helper text and used for the live saving; never pre-fills the price. */
  referenceCents: Cents | null
  initialRetailer?: string
  /** The purchase being edited; leave out to record a new one. */
  purchase?: Purchase
  /** `saved` is true when the purchase was saved, false when cancelled. */
  onDone: (saved: boolean) => void
}) {
  const { commit } = useData()
  const today = useToday()
  const [values, setValues] = useState<PurchaseFormValues>(() =>
    purchase
      ? formValuesFromPurchase(purchase)
      : {
          paid: '',
          purchasedOn: today,
          tax: '',
          shipping: '',
          returnDeadline: '',
          retailer: initialRetailer,
          note: '',
        },
  )
  const dateWasUnknown = purchase?.purchasedOn === null
  const [errors, setErrors] = useState<FieldErrors<keyof PurchaseFormValues>>(
    {},
  )
  const [formError, setFormError] = useState<string | null>(null)

  const set =
    (field: keyof PurchaseFormValues) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [field]: e.target.value }))

  const paid = parseMoney(values.paid)

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = parsePurchaseForm(values, today, {
      allowUnknownDate: dateWasUnknown,
    })
    if (!parsed.ok) {
      setErrors(parsed.errors)
      setFormError(null)
      return
    }
    setErrors({})
    const result = await commit(
      purchase
        ? editPurchase(purchase.id, parsed.value)
        : recordPurchase(productId, parsed.value),
    )
    if (!result.ok) {
      setFormError(result.error)
      return
    }
    onDone(true)
  }

  return (
    <form
      onSubmit={handleSubmit}
      noValidate
      className="grid max-w-prose gap-4 rounded-card border border-line bg-surface p-5"
    >
      <div className="grid gap-4 sm:grid-cols-2">
        <div>
          <TextField
            label="Price you paid"
            hint={
              referenceCents === null
                ? 'After any discount, before tax and shipping. No reference price set.'
                : `After any discount, before tax and shipping. Reference price: ${formatMoney(referenceCents)}.`
            }
            inputMode="decimal"
            value={values.paid}
            onChange={set('paid')}
            error={errors.paid}
            autoComplete="off"
            // Opened by a button the user just pressed; put them in the form.
            autoFocus
          />
          {/* Always rendered so screen readers pick up each change politely. */}
          <p aria-live="polite" className="mt-1.5 text-sm text-muted">
            {paid.ok ? describeSavings(referenceCents, paid.value) : ''}
          </p>
        </div>
        <TextField
          label="Date you bought it"
          hint={dateWasUnknown ? 'Blank if unknown' : undefined}
          type="date"
          value={values.purchasedOn}
          onChange={set('purchasedOn')}
          error={errors.purchasedOn}
        />
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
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
        <Button type="submit">
          {purchase ? 'Save changes' : 'Record purchase'}
        </Button>
        <Button variant="secondary" onClick={() => onDone(false)}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
