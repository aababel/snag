import { useEffect } from 'react'
import { useData } from '../../data/DataProvider'
import { setImageIfEmpty } from '../../data/mutations'
import type { Product } from '../../domain'
import { imageFinder } from './linkPreview'

/**
 * Looks for the picture of every item shown that has a link and no image,
 * once per item and link per session, two requests at a time. A found image is
 * saved only if the item still has no image and the same link (see
 * `setImageIfEmpty`), so an image you typed is never overwritten.
 */
export function useAutoImages(products: readonly Product[]): void {
  useEffect(() => {
    for (const product of products) {
      if (product.url && product.imageUrl === undefined) {
        imageFinder.ask(product.id, product.url)
      }
    }
  }, [products])
}

/**
 * Mounted once, high in the app, so a found image is saved even if the screen
 * that asked for it has already been left (for example after saving a form).
 */
export function useSaveFoundImages(): void {
  const { commit } = useData()
  useEffect(() => {
    imageFinder.setHandler((productId, imageUrl, link) => {
      void commit(setImageIfEmpty(productId, imageUrl, link))
    })
  }, [commit])
}
