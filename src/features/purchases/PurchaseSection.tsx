import { useState } from 'react'
import { useData } from '../../data/DataProvider'
import { undoPurchase } from '../../data/mutations'
import { latestObservation, type Product } from '../../domain'
import { formatMoneyInput } from '../../domain/money'
import { Button } from '../../shared/ui/Button'
import { ConfirmButton } from '../../shared/ui/ConfirmButton'
import { PurchaseForm } from './PurchaseForm'
import { PurchaseSummary } from './PurchaseSummary'

/** On a product page: record a purchase, or see (and undo) the one on file. */
export function PurchaseSection({ product }: { product: Product }) {
  const { data, commit } = useData()
  const [recording, setRecording] = useState(false)

  if (product.status === 'purchased') {
    const purchase = data.purchases.find((p) => p.productId === product.id)
    if (!purchase) return null
    return (
      <section aria-labelledby="purchase-heading" className="mb-10">
        <h2 id="purchase-heading" className="mb-3 font-serif text-xl text-ink">
          Your purchase
        </h2>
        <PurchaseSummary purchase={purchase} />
        <div className="mt-4">
          <ConfirmButton
            label="Undo purchase"
            question="Undo this purchase and put the item back on your list? The tax, shipping, discount and return details you entered will be discarded."
            confirmLabel="Undo purchase"
            onConfirm={() => void commit(undoPurchase(product.id))}
          />
        </div>
      </section>
    )
  }
  if (product.status !== 'wanted') return null

  const latest = latestObservation(product.id, data.observations)
  return (
    <section aria-labelledby="purchase-heading" className="mb-10">
      <h2 id="purchase-heading" className="mb-3 font-serif text-xl text-ink">
        Bought it?
      </h2>
      {recording ? (
        <PurchaseForm
          productId={product.id}
          initialItem={latest ? formatMoneyInput(latest.observedCents) : ''}
          initialRetailer={product.retailer ?? ''}
          onDone={() => setRecording(false)}
        />
      ) : (
        <Button onClick={() => setRecording(true)}>Mark as purchased</Button>
      )}
    </section>
  )
}
