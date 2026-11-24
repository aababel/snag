import { readFile } from 'node:fs/promises'
import { expect, test, type Page } from '@playwright/test'

const LIST = '/lists/list_christmas-2026'

/** The "Spent" figure in Where you stand. */
const spent = (page: Page) =>
  page
    .locator('dt', { hasText: /^Spent$/ })
    .locator('xpath=following-sibling::dd')
const saved = (page: Page) =>
  page
    .locator('dt', { hasText: /^Saved$/ })
    .locator('xpath=following-sibling::dd')

test('add an item, record a price, buy it, then export and restore', async ({
  page,
}, testInfo) => {
  // 1. Add a product with a reference price and a buy target.
  await page.goto(`${LIST}/products/new`)
  await page.getByLabel('Name', { exact: true }).fill('E2E boots')
  await page.getByLabel('Reference price').fill('200')
  await page.getByLabel('Buy target').fill('150')
  await page.getByRole('button', { name: 'Add item' }).click()
  await expect(
    page.getByRole('heading', { name: 'E2E boots', level: 1 }),
  ).toBeVisible()
  await expect(page.getByText('Unknown', { exact: true })).toBeVisible()

  // 2. Record a price at or below target and see the recommendation.
  await page.getByLabel('Price you saw').fill('140')
  await page.getByRole('button', { name: 'Save price' }).click()
  await expect(page.getByText('Buy now', { exact: true })).toBeVisible()
  await expect(
    page.getByText(/at or below your \$150\.00 target/),
  ).toBeVisible()

  // 3. Mark it purchased. The price paid is never pre-filled (even though a
  // price was seen), and the saving against the $200 reference shows live.
  await page.getByRole('button', { name: 'Mark as purchased' }).click()
  await expect(page.getByLabel('Price you paid')).toHaveValue('')
  await expect(page.getByLabel(/discount/i)).toHaveCount(0)
  await page.getByLabel('Price you paid').fill('140')
  await expect(
    page.getByText('You saved $60.00 compared to the $200.00 reference price'),
  ).toBeVisible()
  await page.getByLabel('Tax').fill('11.20')
  await page.getByRole('button', { name: 'Record purchase' }).click()
  await expect(
    page.getByRole('heading', { name: 'Your purchase' }),
  ).toBeVisible()
  await expect(page.getByText('$151.20')).toBeVisible()

  // 4. Spending updates: $100.00 backpack + $151.20.
  await page.goto('/purchases')
  await expect(spent(page)).toContainText('$251.20')

  // 5. It survives a reload.
  await page.reload()
  await expect(spent(page)).toContainText('$251.20')

  // 6. Export a backup.
  await page.goto('/settings')
  const downloadPromise = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export a backup' }).click()
  const download = await downloadPromise
  expect(download.suggestedFilename()).toMatch(
    /^snag-backup-\d{4}-\d{2}-\d{2}\.json$/,
  )
  const backupPath = testInfo.outputPath('backup.json')
  await download.saveAs(backupPath)
  const backup = JSON.parse(await readFile(backupPath, 'utf8')) as {
    app: string
    data: { purchases: unknown[] }
  }
  expect(backup.app).toBe('snag')
  expect(backup.data.purchases).toHaveLength(3) // backpack, hoodie, boots

  // 7. Wipe local data (a fresh start re-seeds), then restore from the file.
  await page.evaluate(() => localStorage.removeItem('snag:data'))
  await page.goto('/purchases')
  await expect(spent(page)).toContainText('$100.00')

  await page.goto('/settings')
  await page.getByLabel('Import a backup').setInputFiles(backupPath)
  await expect(page.getByText(/replaces everything currently/)).toBeVisible()
  await page.getByRole('button', { name: 'Replace my data' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: 'replaced' }),
  ).toBeVisible()

  await page.goto('/purchases')
  await expect(spent(page)).toContainText('$251.20')
  await expect(page.getByRole('link', { name: 'E2E boots' })).toBeVisible()
})

test('importing a damaged file explains the problem and keeps your data', async ({
  page,
}, testInfo) => {
  await page.goto('/settings')
  const bad = testInfo.outputPath('bad.json')
  const { writeFile } = await import('node:fs/promises')
  await writeFile(bad, '{ this is not json')
  await page.getByLabel('Import a backup').setInputFiles(bad)
  await expect(page.getByRole('alert')).toContainText('not valid JSON')
  await expect(page.getByRole('alert')).toContainText('has not been changed')
  await page.goto('/purchases')
  await expect(spent(page)).toContainText('$100.00')
})

test('accept a suggested target, and a set target is never overridden', async ({
  page,
}) => {
  await page.goto(`${LIST}/products/new`)
  await page.getByLabel('Name', { exact: true }).fill('E2E scarf')
  await page.getByLabel('Reference price').fill('50')
  // Suggested from the reference price, but not applied on its own.
  await expect(
    page.getByText('Reference price $50.00 minus 20%.'),
  ).toBeVisible()
  await expect(page.getByLabel('Buy target')).toHaveValue('')
  await page.getByRole('button', { name: 'Use this' }).click()
  await expect(page.getByLabel('Buy target')).toHaveValue('40.00')
  await page.getByRole('button', { name: 'Add item' }).click()
  await expect(
    page.getByRole('heading', { name: 'E2E scarf', level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByText('Buy target').locator('xpath=following-sibling::dd'),
  ).toHaveText('$40.00')

  // With a target set, the suggestion waits until asked for.
  await expect(page.getByText('Suggested target')).toHaveCount(0)
  await page.getByRole('button', { name: 'Suggest a target' }).click()
  await expect(page.getByText('Suggested target')).toBeVisible()
  await page.getByRole('button', { name: 'Dismiss' }).click()
  await expect(
    page.getByText('Buy target').locator('xpath=following-sibling::dd'),
  ).toHaveText('$40.00')
})

const dollars = (text: string) => Number(text.replace(/[$,]/g, ''))

test('Purchases: spent, saved and the to-go subtraction', async ({ page }) => {
  await page.goto('/purchases')
  await expect(spent(page)).toContainText('$100.00')
  await expect(saved(page)).toContainText('$0.00')

  // Buy the Revice jeans (reference $88.00) for $68.00 plus $5.00 tax.
  await page.goto(`${LIST}/products/product_seed-revice-tlc-jeans`)
  await page.getByRole('button', { name: 'Mark as purchased' }).click()
  await page.getByLabel('Price you paid').fill('68')
  await page.getByLabel('Tax').fill('5')
  await page.getByRole('button', { name: 'Record purchase' }).click()
  await expect(
    page.getByRole('heading', { name: 'Your purchase' }),
  ).toBeVisible()

  await page.goto('/purchases')
  await expect(spent(page)).toContainText('$173.00') // 100 + 68 + 5
  await expect(saved(page)).toContainText('$20.00') // 88 - 68, tax excluded

  // The list's own page shows the same for that list.
  await page.goto(LIST)
  const listSection = page.locator('section', {
    has: page.getByRole('heading', { name: 'Spent and saved in this list' }),
  })
  await expect(
    listSection
      .locator('dt', { hasText: /^Spent$/ })
      .locator('xpath=following-sibling::dd'),
  ).toContainText('$173.00')
  await expect(
    listSection
      .locator('dt', { hasText: /^Saved$/ })
      .locator('xpath=following-sibling::dd'),
  ).toContainText('$20.00')
  await page.goto('/purchases')

  // Four items remain: $518.95 - $88.00 = $430.95 at full price, and the
  // three rows add up on screen.
  const cells = page
    .getByRole('table', { name: 'Still to buy' })
    .getByRole('cell')
  await expect(cells.nth(0)).toHaveText('$430.95')
  const full = dollars(await cells.nth(0).innerText())
  const planned = dollars(await cells.nth(1).innerText())
  const toGo = dollars(await cells.nth(2).innerText())
  expect(Math.round((full - planned) * 100)).toBe(Math.round(toGo * 100))
})

test('automatic budget: labelled, links to the budget field, and replaced by your own', async ({
  page,
}) => {
  await page.goto('/purchases')
  await expect(
    page.getByRole('heading', { name: 'Budget (automatic)' }),
  ).toBeVisible()
  await page.getByRole('link', { name: 'Set your budget' }).click()
  await expect(page.getByLabel('Total budget')).toBeFocused()
  await page.getByLabel('Total budget').fill('2000')
  await page.getByRole('button', { name: 'Save settings' }).click()
  await expect(
    page.getByRole('status').filter({ hasText: /^Saved\.$/ }),
  ).toBeVisible()

  await page.goto('/purchases')
  await expect(
    page.getByRole('heading', { name: 'Budget', exact: true }),
  ).toBeVisible()
  await expect(page.getByText(/automatic/i)).toHaveCount(0)
  await expect(page.getByText(/spent\./).first()).toContainText('$2,000.00')
})

test('Home has shopping actions only; money lives on Purchases', async ({
  page,
}) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Home', level: 1 }),
  ).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Needs your attention' }),
  ).toBeVisible()
  await expect(page.getByText('Where you stand')).toHaveCount(0)
  await expect(page.getByText(/Budget/)).toHaveCount(0)
  await expect(page.getByRole('table')).toHaveCount(0)
})

test('a purchased card on the list shows what was paid, not a target', async ({
  page,
}) => {
  await page.goto(LIST)
  const bought = page.locator('section', {
    has: page.getByRole('heading', { name: 'Bought', level: 2 }),
  })
  await expect(bought.getByText('Paid $100.00')).toBeVisible()
  await expect(bought.getByText('Paid the reference price')).toBeVisible()
  await expect(bought.getByText(/Target|Buy now/)).toHaveCount(0)
})
