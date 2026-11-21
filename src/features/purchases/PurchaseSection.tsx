import { useEffect, useRef, useState } from 'react'
import { useData } from '../../data/DataProvider'
import { undoPurchase } from '../../data/mutations'
import type { Product, Purchase } from '../../domain'
import { Button } from '../../shared/ui/Button'
import { ConfirmButton } from '../../shared/ui/ConfirmButton'
import { PurchaseForm } from './PurchaseForm'
import { PurchaseSummary } from './PurchaseSummary'

/** On a product page: record a purchase, or see (and undo) the one on file. */
export function PurchaseSection({ product }: { product: Product }) {
  const { data } = useData()
  const [recording, setRecording] = useState(false)
  const [justSaved, setJustSaved] = useState(false)
  const openRef = useRef<HTMLButtonElement>(null)
  const wasRecording = useRef(false)

  // The button is replaced by the form while recording. Cancelling hands focus
  // back to the button; saving hands it to the "Your purchase" heading.
  useEffect(() => {
    if (wasRecording.current && !recording && !justSaved) {
      openRef.current?.focus()
    }
    wasRecording.current = recording
  }, [recording, justSaved])

  if (product.status === 'purchased') {
    const purchase = data.purchases.find((p) => p.productId === product.id)
    if (!purchase) return null
    return (
      <PurchasedView
        product={product}
        purchase={purchase}
        focusHeading={justSaved}
      />
    )
  }
  if (product.status !== 'wanted') return null

  return (
    <section aria-labelledby="purchase-heading" className="mb-10">
      <h2 id="purchase-heading" className="mb-3 font-serif text-xl text-ink">
        Bought it?
      </h2>
      {recording ? (
        <PurchaseForm
          productId={product.id}
          referenceCents={product.referenceCents}
          initialRetailer={product.retailer ?? ''}
          onDone={(saved) => {
            setJustSaved(saved)
            setRecording(false)
          }}
        />
      ) : (
        <Button ref={openRef} onClick={() => setRecording(true)}>
          Mark as purchased
        </Button>
      )}
    </section>
  )
}

function PurchasedView({
  product,
  purchase,
  focusHeading,
}: {
  product: Product
  purchase: Purchase
  focusHeading: boolean
}) {
  const { commit } = useData()
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    if (focusHeading) headingRef.current?.focus()
  }, [focusHeading])

  return (
    <section aria-labelledby="purchase-heading" className="mb-10">
      <h2
        id="purchase-heading"
        ref={headingRef}
        tabIndex={-1}
        className="mb-3 font-serif text-xl text-ink outline-none"
      >
        Your purchase
      </h2>
      <PurchaseSummary
        purchase={purchase}
        referenceCents={product.referenceCents}
      />
      <div className="mt-4">
        <ConfirmButton
          label="Undo purchase"
          question="Undo this purchase and put the item back on your list? The price paid, tax, shipping and return details you entered will be discarded."
          confirmLabel="Undo purchase"
          onConfirm={() => void commit(undoPurchase(product.id))}
        />
      </div>
    </section>
  )
}
