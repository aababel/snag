import { useState, type FormEvent } from 'react'
import {
  AVAILABILITY,
  type Availability,
  type PriceObservation,
} from '../../domain'
import { formatMoneyInput, parseMoney } from '../../domain/money'
import type { ProductInput } from '../../data/mutations'
import { Button } from '../../shared/ui/Button'
import { SelectField, TextField } from '../../shared/ui/Field'
import { requestPreview } from './linkPreview'
import { SuggestedTarget } from './SuggestedTarget'
import {
  parseProductForm,
  type FieldErrors,
  type ProductFormValues,
} from './formParsing'

const AVAILABILITY_LABELS: Record<Availability, string> = {
  'in-stock': 'In stock',
  'out-of-stock': 'Out of stock',
  unknown: "I don't know yet",
}

export function ProductForm({
  initial,
  submitLabel,
  onSubmit,
  onCancel,
  productId = '',
  observations = [],
  suggestionDiscountPercent,
}: {
  initial: ProductFormValues
  submitLabel: string
  /** Resolves to an error message to show, or `null` on success. */
  onSubmit: (input: ProductInput) => Promise<string | null>
  onCancel: () => void
  /** Empty for a new item, which has no price history. */
  productId?: string
  observations?: readonly PriceObservation[]
  suggestionDiscountPercent: number
}) {
  const [values, setValues] = useState(initial)
  const [errors, setErrors] = useState<FieldErrors<keyof ProductFormValues>>({})
  const [formError, setFormError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)
  const [finding, setFinding] = useState(false)
  const [findMessage, setFindMessage] = useState('')
  // The image address we filled in ourselves; only that may be replaced by a retry.
  const [foundImage, setFoundImage] = useState<string | null>(null)

  const text =
    (field: keyof ProductFormValues) =>
    (e: React.ChangeEvent<HTMLInputElement>) =>
      setValues((v) => ({ ...v, [field]: e.target.value }))

  const parsedReference = parseMoney(values.reference)
  const referenceCents = parsedReference.ok ? parsedReference.value : null

  async function findImage() {
    if (finding) return
    const link = values.url.trim()
    if (link === '') {
      setFindMessage('Add a product link first, then try again.')
      return
    }
    setFinding(true)
    setFindMessage('Looking for an image...')
    const outcome = await requestPreview(link)
    setFinding(false)
    if (outcome.imageUrl) {
      setValues((v) =>
        v.imageUrl.trim() === '' || v.imageUrl === foundImage
          ? { ...v, imageUrl: outcome.imageUrl }
          : v,
      )
      setFoundImage(outcome.imageUrl)
      setFindMessage('Found an image.')
    } else {
      setFindMessage(
        "Couldn't find an image for this link. Some stores block this. You can paste an image address instead.",
      )
    }
  }

  async function handleSubmit(event: FormEvent) {
    event.preventDefault()
    const parsed = parseProductForm(values)
    if (!parsed.ok) {
      setErrors(parsed.errors)
      setFormError('Fix the highlighted fields and try again.')
      return
    }
    setErrors({})
    setFormError(null)
    setBusy(true)
    const problem = await onSubmit(parsed.value)
    setBusy(false)
    if (problem) setFormError(problem)
  }

  return (
    <form onSubmit={handleSubmit} noValidate className="grid max-w-prose gap-5">
      <TextField
        label="Name"
        value={values.name}
        onChange={text('name')}
        error={errors.name}
        autoComplete="off"
      />
      <div className="grid gap-5 sm:grid-cols-2">
        <TextField
          label="Color"
          value={values.color}
          onChange={text('color')}
        />
        <TextField label="Size" value={values.size} onChange={text('size')} />
      </div>
      <TextField
        label="Retailer"
        value={values.retailer}
        onChange={text('retailer')}
      />
      <div className="grid gap-5 sm:grid-cols-3">
        <TextField
          label="Reference price"
          hint="What it usually costs"
          inputMode="decimal"
          value={values.reference}
          onChange={text('reference')}
          error={errors.reference}
        />
        <TextField
          label="Buy target"
          hint="Buy at or below this"
          inputMode="decimal"
          value={values.target}
          onChange={text('target')}
          error={errors.target}
        />
        <TextField
          label="Consider up to"
          hint="Optional ceiling"
          inputMode="decimal"
          value={values.consider}
          onChange={text('consider')}
          error={errors.consider}
        />
      </div>
      <SuggestedTarget
        productId={productId}
        referenceCents={referenceCents}
        observations={observations}
        discountPercent={suggestionDiscountPercent}
        targetIsSet={values.target.trim() !== ''}
        onUse={(cents) =>
          setValues((v) => ({ ...v, target: formatMoneyInput(cents) }))
        }
      />
      <SelectField
        label="Availability"
        value={values.availability}
        onChange={(v) =>
          setValues((prev) => ({ ...prev, availability: v as Availability }))
        }
        options={AVAILABILITY.map((a) => ({
          value: a,
          label: AVAILABILITY_LABELS[a],
        }))}
        error={errors.availability}
      />
      <TextField
        label="Product link"
        type="url"
        inputMode="url"
        value={values.url}
        onChange={text('url')}
        error={errors.url}
      />
      <TextField
        label="Image link"
        hint="Optional. Your browser loads it; Snag never fetches images itself."
        type="url"
        inputMode="url"
        value={values.imageUrl}
        onChange={text('imageUrl')}
        error={errors.imageUrl}
      />
      <div className="-mt-2">
        {values.imageUrl.trim() === '' || values.imageUrl === foundImage ? (
          <Button
            variant="secondary"
            onClick={() => void findImage()}
            aria-busy={finding}
          >
            Find image
          </Button>
        ) : null}
        {/* Always rendered so screen readers pick up each message politely. */}
        <p role="status" className="mt-2 max-w-prose text-sm text-muted">
          {findMessage}
        </p>
      </div>
      <TextField label="Notes" value={values.notes} onChange={text('notes')} />

      {formError ? (
        <p role="alert" className="text-sm text-wait-fg">
          {formError}
        </p>
      ) : null}
      <div className="flex flex-wrap gap-3">
        <Button type="submit" disabled={busy}>
          {submitLabel}
        </Button>
        <Button variant="secondary" onClick={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  )
}
