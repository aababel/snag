import { expect, test, type Page, type Route } from '@playwright/test'

const LIST = '/lists/list_christmas-2026'
const PIXEL = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
)
const IMAGE_HOST = 'https://images.snag-test.invalid'

/**
 * Stands in for both the preview endpoint and the image host, and fails the
 * test if the page tries to reach anything else on the internet (no real
 * retailer request is ever made from a test).
 */
async function mockPreview(
  page: Page,
  answer: (link: string, route: Route) => Promise<void> | void,
) {
  const asked: string[] = []
  const stray: string[] = []
  await page.route('**/api/link-preview**', async (route) => {
    const link = new URL(route.request().url()).searchParams.get('url') ?? ''
    asked.push(link)
    await answer(link, route)
  })
  await page.route(`${IMAGE_HOST}/**`, (route) =>
    route.fulfill({ status: 200, contentType: 'image/png', body: PIXEL }),
  )
  page.on('request', (request) => {
    const { hostname, protocol } = new URL(request.url())
    if (
      protocol.startsWith('http') &&
      hostname !== 'localhost' &&
      hostname !== 'images.snag-test.invalid'
    ) {
      stray.push(request.url())
    }
  })
  return { asked, stray }
}

const found = (route: Route, n: string) =>
  route.fulfill({
    status: 200,
    contentType: 'application/json',
    body: JSON.stringify({ imageUrl: `${IMAGE_HOST}/${n}.png` }),
  })

test('a list finds the pictures of items that have a link and no image', async ({
  page,
}) => {
  const { asked, stray } = await mockPreview(page, (link, route) =>
    found(route, encodeURIComponent(new URL(link).hostname)),
  )
  await page.goto(LIST)
  const ugg = page.getByAltText('UGG Classic Ultra Mini Platform')
  await expect(ugg).toBeVisible()
  await expect(ugg).toHaveAttribute('src', /images\.snag-test\.invalid/)
  await expect(ugg).toHaveAttribute('loading', 'lazy')
  await expect(ugg).toHaveAttribute('referrerpolicy', 'no-referrer')
  await expect(page.getByRole('img')).toHaveCount(5) // five seeded links; the bought backpack and hoodie have none
  expect(asked).toHaveLength(5)
  expect(stray).toEqual([])

  // Saved: a reload shows the images without asking again for these items.
  await page.reload()
  await expect(
    page.getByAltText('UGG Classic Ultra Mini Platform'),
  ).toBeVisible()
  await page.waitForTimeout(300)
  expect(asked).toHaveLength(5)
})

test('Find image on the item form fills the field, and an entered image is never touched', async ({
  page,
}) => {
  const { stray } = await mockPreview(page, (_link, route) =>
    found(route, 'form'),
  )
  await page.goto(`${LIST}/products/new`)
  await page.getByLabel('Name', { exact: true }).fill('E2E scarf')
  await page.getByLabel('Product link').fill('https://shop.example.com/scarf')
  await page.getByRole('button', { name: 'Find image' }).click()
  await expect(page.getByLabel('Image link')).toHaveValue(
    `${IMAGE_HOST}/form.png`,
  )
  await expect(
    page.getByRole('status').filter({ hasText: 'Found an image.' }),
  ).toBeVisible()
  expect(stray).toEqual([])
})

test('when the finder is unavailable the form says so calmly and the tile stays', async ({
  page,
}) => {
  await mockPreview(page, (_link, route) =>
    route.fulfill({ status: 404, body: 'nope' }),
  )
  await page.goto(`${LIST}/products/new`)
  await page.getByLabel('Name', { exact: true }).fill('E2E scarf')
  await page.getByLabel('Product link').fill('https://shop.example.com/scarf')
  await page.getByRole('button', { name: 'Find image' }).click()
  await expect(
    page.getByText(
      "Couldn't find an image for this link. Some stores block this. You can paste an image address instead.",
    ),
  ).toBeVisible()
  // Manual entry still works.
  await page.getByLabel('Image link').fill(`${IMAGE_HOST}/mine.png`)
  await page.getByRole('button', { name: 'Add item' }).click()
  await expect(
    page.getByRole('heading', { name: 'E2E scarf', level: 1 }),
  ).toBeVisible()
  await expect(page.getByAltText('E2E scarf')).toHaveAttribute(
    'src',
    `${IMAGE_HOST}/mine.png`,
  )
})

test('an image that fails to load falls back to the letter tile', async ({
  page,
}) => {
  await mockPreview(page, (_link, route) =>
    route.fulfill({ status: 404, body: '' }),
  )
  await page.route(`${IMAGE_HOST}/broken.png`, (route) => route.abort())
  await page.goto(`${LIST}/products/new`)
  await page.getByLabel('Name', { exact: true }).fill('E2E scarf')
  await page.getByLabel('Image link').fill(`${IMAGE_HOST}/broken.png`)
  await page.getByRole('button', { name: 'Add item' }).click()
  await expect(
    page.getByRole('heading', { name: 'E2E scarf', level: 1 }),
  ).toBeVisible()
  await expect(page.getByAltText('E2E scarf')).toHaveCount(0)
  await expect(page.getByText('E', { exact: true }).first()).toBeVisible() // the monogram
})
