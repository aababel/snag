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

test('a very long, unbroken product name does not break any page layout', async ({
  page,
}) => {
  await page.setViewportSize({ width: 390, height: 800 })
  await page.goto('/')
  await page.getByRole('heading', { level: 1 }).first().waitFor()
  // Add rows to the data Snag saved (same envelope the app writes).
  await page.evaluate(() => {
    const now = '2026-11-20T12:00:00.000Z'
    const raw = localStorage.getItem('snag:data')
    const env = JSON.parse(raw as string)
    const name = 'Supercalifragilisticexpialidocious' + 'x'.repeat(100)
    env.data.products.push({
      id: 'product_long',
      listId: 'list_christmas-2026',
      name,
      color: 'y'.repeat(80),
      retailer: 'z'.repeat(80),
      referenceCents: 10000,
      targetCents: 8000,
      considerCents: null,
      availability: 'unknown',
      status: 'wanted',
      createdAt: now,
      updatedAt: now,
    })
    env.data.observations.push({
      id: 'observation_long',
      productId: 'product_long',
      observedCents: 7000,
      observedOn: '2026-11-19',
      recordedAt: now,
      retailer: 'r'.repeat(80),
      note: 'n'.repeat(120),
    })
    env.data.tasks.push({
      id: 'task_long',
      title: 't'.repeat(150),
      kind: 'custom',
      dueOn: '2026-11-20',
      productId: 'product_long',
      done: false,
      completedAt: null,
      sourceNote: null,
      createdAt: now,
    })
    env.data.lists.push({
      id: 'list_long',
      name: 'L'.repeat(140),
      occasion: 'O'.repeat(100),
      createdAt: now,
    })
    env.data.products.push({
      id: 'product_bought',
      listId: 'list_long',
      name: 'B'.repeat(140),
      referenceCents: 5000,
      targetCents: null,
      considerCents: null,
      availability: 'in-stock',
      status: 'purchased',
      createdAt: now,
      updatedAt: now,
    })
    env.data.purchases.push({
      id: 'purchase_bought',
      productId: 'product_bought',
      purchasedOn: '2026-11-10',
      itemCents: 4500,
      discountCents: null,
      taxCents: 400,
      shippingCents: null,
      returnDeadline: '2026-12-01',
      retailer: 'R'.repeat(100),
      note: 'N'.repeat(150),
      recordedAt: now,
    })
    localStorage.setItem('snag:data', JSON.stringify(env))
  })
  for (const route of [
    '/lists',
    '/lists/list_long',
    '/lists/list_long/products/product_bought',
    '/purchases',
    '/',
    '/lists/list_christmas-2026',
    '/lists/list_christmas-2026/products/product_long',
    '/lists/list_christmas-2026/products/product_long/edit',
    '/calendar',
  ]) {
    await page.goto(route)
    await page.getByRole('heading', { level: 1 }).first().waitFor()
    const overflow = await page.evaluate<number>(
      'document.documentElement.scrollWidth - document.documentElement.clientWidth',
    )
    expect(overflow, route).toBeLessThanOrEqual(0)
  }
})
