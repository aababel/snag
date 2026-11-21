import { expect, test } from '@playwright/test'

const LIST = '/lists/list_christmas-2026'
const ROUTES = [
  '/',
  '/lists',
  LIST,
  `${LIST}/products/product_seed-revice-tlc-jeans`,
  `${LIST}/products/product_seed-revice-tlc-jeans/edit`,
  `${LIST}/products/new`,
  '/calendar',
  '/purchases',
  '/settings',
]

for (const width of [320, 390]) {
  test(`no horizontal overflow at ${width}px`, async ({ page }) => {
    await page.setViewportSize({ width, height: 800 })
    for (const route of ROUTES) {
      await page.goto(route)
      await page.getByRole('heading', { level: 1 }).first().waitFor()
      const overflow = await page.evaluate<number>(
        'document.documentElement.scrollWidth - document.documentElement.clientWidth',
      )
      expect(overflow, route).toBeLessThanOrEqual(0)
    }
  })
}

test('purchase links are comfortable tap targets', async ({ page }) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/purchases')
  const link = page.getByRole('link', { name: 'Supreme Fleece Backpack' })
  const box = await link.boundingBox()
  expect(box?.height ?? 0).toBeGreaterThanOrEqual(44)
})
