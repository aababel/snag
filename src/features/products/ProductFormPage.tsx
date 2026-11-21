import { useNavigate, useParams } from 'react-router'
import { useData } from '../../data/DataProvider'
import { addProduct, updateProduct } from '../../data/mutations'
import { BackLink } from '../../shared/ui/BackLink'
import { EmptyState } from '../../shared/ui/EmptyState'
import { PageHeader } from '../../shared/ui/PageHeader'
import { imageFinder } from './linkPreview'
import { ProductForm } from './ProductForm'
import { EMPTY_PRODUCT_FORM, formValuesFromProduct } from './formParsing'

/** Handles both `/lists/:listId/products/new` and `.../:productId/edit`. */
export function ProductFormPage() {
  const { listId = '', productId } = useParams()
  const { data, commit } = useData()
  const navigate = useNavigate()

  const list = data.lists.find((l) => l.id === listId)
  const product = productId
    ? data.products.find((p) => p.id === productId)
    : undefined

  if (!list || (productId && !product)) {
    return (
      <>
        <BackLink to="/lists">All lists</BackLink>
        <EmptyState title="We can't find that">
          It may have been deleted. Head back to your lists to pick another.
        </EmptyState>
      </>
    )
  }

  const back = product
    ? `/lists/${list.id}/products/${product.id}`
    : `/lists/${list.id}`

  return (
    <>
      <BackLink to={back}>{product ? product.name : list.name}</BackLink>
      <PageHeader title={product ? 'Edit item' : 'Add an item'} />
      <ProductForm
        initial={product ? formValuesFromProduct(product) : EMPTY_PRODUCT_FORM}
        submitLabel={product ? 'Save changes' : 'Add item'}
        onCancel={() => void navigate(back)}
        productId={product?.id}
        observations={data.observations}
        suggestionDiscountPercent={data.settings.suggestionDiscountPercent}
        onSubmit={async (input) => {
          const result = await commit(
            product
              ? updateProduct(product.id, input)
              : addProduct(list.id, input),
          )
          if (!result.ok) return result.error
          // A new or changed link, and no image yet: look for the picture.
          if (result.value.url && result.value.imageUrl === undefined) {
            imageFinder.ask(result.value.id, result.value.url)
          }
          void navigate(`/lists/${list.id}/products/${result.value.id}`)
          return null
        }}
      />
    </>
  )
}
