import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page, type Route } from '@playwright/test'

const LIST = '/lists/list_christmas-2026'
const UGG = `${LIST}/products/product_seed-ugg-classic-ultra-mini-platform`

/**
 * Stands in for the price endpoint (and quiets the image finder). A test never
 * reaches a real retailer: any request to another host fails the test.
 */
async function mockEndpoints(
  page: Page,
  answer: (link: string, route: Route) => Promise<void> | void,
) {
  const asked: string[] = []
  const stray: string[] = []
  await page.route('**/api/check-price**', async (route) => {
    const link = new URL(route.request().url()).searchParams.get('url') ?? ''
    asked.push(link)
    await answer(link, route)
  })
  await page.route('**/api/link-preview**', (route) =>
    route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ imageUrl: null, reason: 'none' }),
    }),
  )
  page.on('request', (request) => {
    const { hostname, protocol } = new URL(request.url())
    if (protocol.startsWith('http') && hostname !== 'localhost') {
      stray.push(request.url())
    }
  })
  return { asked, stray }
}

const price = (route: Route, priceCents: number, variant = 'not-confirmed') =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      ok: true,
      checkedUrl: 'https://www.nordstrom.com/s/ugg/7267060',
      price: {
        priceCents,
        currency: 'USD',
        availability: 'in-stock',
        source: 'json-ld',
        variant,
      },
    }),
  })

const blocked = (route: Route) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({
      ok: false,
      kind: 'blocked',
      reason:
        'The store blocked the request. Snag does not try to get around that.',
    }),
  })

test('Check price records an auto-checked price that survives a reload', async ({
  page,
}) => {
  const { asked, stray } = await mockEndpoints(page, (_link, route) =>
    price(route, 14499),
  )
  await page.goto(UGG)
  await page.getByRole('button', { name: 'Check price' }).click()

  await expect(page.getByText('Found $144.99.')).toBeVisible()
  await expect(
    page.getByText(/could not confirm the price applies to your size or color/),
  ).toBeVisible()
  await expect(page.getByText(/Last checked/)).toBeVisible()
  await expect(
    page.getByRole('cell', { name: /Auto-checked, variant not confirmed/ }),
  ).toBeVisible()
  expect(asked).toHaveLength(1)

  await page.reload()
  await expect(
    page.getByRole('cell', { name: /\$144\.99.*Auto-checked/ }),
  ).toBeVisible()
  await expect(page.getByText(/Last checked/)).toBeVisible()
  expect(stray).toEqual([])
})

test('a blocked store explains itself and sends you to manual entry in one tap', async ({
  page,
}) => {
  await mockEndpoints(page, (_link, route) => blocked(route))
  await page.goto(UGG)
  await page.getByRole('button', { name: 'Check price' }).click()

  await expect(page.getByText(/The store blocked the request/)).toBeVisible()
  await page.getByRole('button', { name: 'Enter the price yourself' }).click()
  await expect(page.getByLabel('Price you saw')).toBeFocused()

  await page.getByLabel('Price you saw').fill('150')
  await page.getByRole('button', { name: 'Save price' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: 'Price saved.' }),
  ).toBeVisible()
  // Manual entry still works, and its label stays distinct.
  await expect(page.getByRole('cell', { name: /Entered by you/ })).toBeVisible()
})

test('a second tap while checking sends only one request', async ({ page }) => {
  let release: () => void = () => {}
  const gate = new Promise<void>((resolve) => (release = resolve))
  const { asked } = await mockEndpoints(page, async (_link, route) => {
    await gate
    await price(route, 14499)
  })
  await page.goto(UGG)
  const button = page.getByRole('button', { name: 'Check price' })
  await button.click()
  await expect(page.getByRole('button', { name: /Checking/ })).toBeDisabled()
  release()
  await expect(page.getByText('Found $144.99.')).toBeVisible()
  expect(asked).toHaveLength(1)
})

test('Check all reads each linked item once, one after another', async ({
  page,
}) => {
  test.setTimeout(60_000)
  const { asked, stray } = await mockEndpoints(page, (_link, route) =>
    price(route, 5000),
  )
  await page.goto(LIST)
  await page.getByRole('button', { name: 'Check all 5 prices' }).click()
  await expect(
    page.getByText(/Checked 5 of 5: 5 prices found, 0 could not be read\./),
  ).toBeVisible({ timeout: 30_000 })
  expect(new Set(asked).size).toBe(5)
  expect(stray).toEqual([])
})

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`axe (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    test('the product page after a failed check has no violations', async ({
      page,
    }) => {
      await mockEndpoints(page, (_link, route) => blocked(route))
      await page.goto(UGG)
      await page.getByRole('button', { name: 'Check price' }).click()
      await expect(
        page.getByText(/The store blocked the request/),
      ).toBeVisible()
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect(
        results.violations.map((v) => ({
          rule: v.id,
          nodes: v.nodes.map((n) => n.target.join(' ')),
        })),
      ).toEqual([])
    })

    test('the list page with Check all has no violations', async ({ page }) => {
      await mockEndpoints(page, (_link, route) => price(route, 5000))
      await page.goto(LIST)
      await expect(
        page.getByRole('button', { name: 'Check all 5 prices' }),
      ).toBeVisible()
      const results = await new AxeBuilder({ page })
        .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
        .analyze()
      expect(
        results.violations.map((v) => ({
          rule: v.id,
          nodes: v.nodes.map((n) => n.target.join(' ')),
        })),
      ).toEqual([])
    })
  })
}
