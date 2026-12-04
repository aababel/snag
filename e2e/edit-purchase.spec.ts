import { expect, test, type Page } from '@playwright/test'

const HOODIE =
  '/lists/list_christmas-2026/products/product_seed-aritzia-cozy-sweatfleece-hoodie'

/** A figure in Where you stand. */
const figure = (page: Page, label: 'Spent' | 'Saved') =>
  page
    .locator('dt', { hasText: new RegExp(`^${label}$`) })
    .locator('xpath=following-sibling::dd')

test('fill in and then correct a recorded purchase', async ({ page }) => {
  await page.goto('/purchases')
  await expect(figure(page, 'Spent')).toContainText('$100.00')

  // The seeded hoodie was bought with nothing recorded about the price.
  await page.goto(HOODIE)
  await page.getByRole('button', { name: 'Edit purchase' }).click()
  await expect(page.getByLabel('Price you paid')).toHaveValue('')
  await expect(page.getByLabel(/discount/i)).toHaveCount(0)

  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByLabel('Price you paid')).toHaveAttribute(
    'aria-invalid',
    'true',
  )

  await page.getByLabel('Price you paid').fill('48')
  await page.getByLabel('Tax').fill('4.20')
  await page.getByLabel('Shipping').fill('5')
  await page.getByLabel('Retailer').fill('Aritzia Online')
  await page.getByLabel('Note').fill('Gift receipt')
  await page.getByRole('button', { name: 'Save changes' }).click()

  const heading = page.getByRole('heading', { name: 'Your purchase' })
  await expect(heading).toBeFocused()
  await expect(page.getByText('$57.20')).toBeVisible()
  await expect(page.getByText(/at Aritzia Online/)).toBeVisible()
  await expect(page.getByText('Gift receipt')).toBeVisible()

  await page.goto('/purchases')
  await expect(figure(page, 'Spent')).toContainText('$157.20')

  // Correct it again; the form starts from what was saved.
  await page.goto(HOODIE)
  await page.getByRole('button', { name: 'Edit purchase' }).click()
  await expect(page.getByLabel('Price you paid')).toHaveValue('48.00')
  await page.getByLabel('Price you paid').fill('40')
  await page.getByLabel('Date you bought it').fill('2026-11-27')
  await page.getByLabel('Return deadline').fill('2027-01-15')
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('$49.20')).toBeVisible()
  await expect(page.getByText('Bought Nov 27, 2026')).toBeVisible()
  await expect(page.getByText('Return by Jan 15, 2027')).toBeVisible()

  await page.goto('/purchases')
  await expect(figure(page, 'Spent')).toContainText('$149.20')
  await page.reload()
  await expect(figure(page, 'Spent')).toContainText('$149.20')
})

test('shows the saving against the reference price while editing', async ({
  page,
}) => {
  await page.goto('/lists/list_christmas-2026/products/new')
  await page.getByLabel('Name', { exact: true }).fill('E2E scarf')
  await page.getByLabel('Reference price').fill('80')
  await page.getByRole('button', { name: 'Add item' }).click()
  await page.getByRole('button', { name: 'Mark as purchased' }).click()
  await page.getByLabel('Price you paid').fill('70')
  await page.getByRole('button', { name: 'Record purchase' }).click()

  await page.getByRole('button', { name: 'Edit purchase' }).click()
  await page.getByLabel('Price you paid').fill('55')
  await expect(
    page.getByText('You saved $25.00 compared to the $80.00 reference price'),
  ).toBeVisible()
  await page.getByRole('button', { name: 'Save changes' }).click()
  await expect(page.getByText('$55.00').first()).toBeVisible()
  await page.goto('/purchases')
  // The $100.00 backpack plus the corrected $55.00.
  await expect(figure(page, 'Spent')).toContainText('$155.00')
})
