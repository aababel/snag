import { expect, test, type Locator, type Page } from '@playwright/test'

const LIST = '/lists/list_christmas-2026'
const JEANS = `${LIST}/products/product_seed-revice-tlc-jeans`

/** Focus a control and activate it with the keyboard, as a keyboard user would. */
async function press(control: Locator, key = 'Enter') {
  await control.focus()
  await control.page().keyboard.press(key)
}

async function expectFocus(page: Page, name: string | RegExp) {
  await expect(
    page.locator(':focus'),
    'focus should land on a real control, not be lost to the page',
  ).toHaveAccessibleName(name)
}

test('suggested target: focus follows each step', async ({ page }) => {
  await page.goto(JEANS)
  await page.getByRole('heading', { level: 1 }).waitFor()

  await press(page.getByRole('button', { name: 'Suggest a target' }))
  await expectFocus(page, 'Use this')

  await press(page.getByRole('button', { name: 'Dismiss' }))
  await expectFocus(page, 'Suggest a target')

  await press(page.getByRole('button', { name: 'Suggest a target' }))
  await press(page.getByRole('button', { name: 'Use this' }))
  await expect(
    page.getByText('Buy target').locator('xpath=following-sibling::dd'),
  ).toHaveText('$70.40')
  await expectFocus(page, 'Suggest a target')
  await expect(page.getByText('Target set to $70.40.')).toBeAttached()
})

test('suggested target on the form: Use this keeps focus on a control', async ({
  page,
}) => {
  await page.goto(`${LIST}/products/new`)
  await page.getByLabel('Reference price').fill('100')
  await press(page.getByRole('button', { name: 'Use this' }))
  await expect(page.getByLabel('Buy target')).toHaveValue('80.00')
  await expectFocus(page, 'Suggest a target')
})

test('two-step delete: focus moves to the safe choice and back', async ({
  page,
}) => {
  await page.goto(JEANS)
  await page.getByRole('heading', { level: 1 }).waitFor()
  await press(page.getByRole('button', { name: 'Delete item' }))
  await expectFocus(page, 'Keep it')
  await press(page.getByRole('button', { name: 'Keep it' }))
  await expectFocus(page, 'Delete item')
})

test('add task: focus enters the form and returns to the button', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('heading', { level: 1 }).waitFor()
  await press(page.getByRole('button', { name: 'Add a task' }))
  await expectFocus(page, 'What to do')
  await press(page.getByRole('button', { name: 'Cancel' }))
  await expectFocus(page, /Add a task/)
})

test('keyboard only: add an item, record a price, buy it', async ({ page }) => {
  await page.goto(`${LIST}/products/new`)
  await page.getByLabel('Name', { exact: true }).focus()
  await page.keyboard.type('Keyboard boots')
  await page.getByLabel('Reference price').focus()
  await page.keyboard.type('100')
  await press(page.getByRole('button', { name: 'Use this' }))
  await press(page.getByRole('button', { name: 'Add item' }))
  await expect(
    page.getByRole('heading', { name: 'Keyboard boots', level: 1 }),
  ).toBeVisible()

  await page.getByLabel('Price you saw').focus()
  await page.keyboard.type('75')
  await page.keyboard.press('Enter') // submits the form
  await expect(
    page.getByRole('status').filter({ hasText: 'Price saved.' }),
  ).toHaveText('Price saved.')

  // Opening the form puts focus in the price paid, which starts empty.
  await press(page.getByRole('button', { name: 'Mark as purchased' }))
  await expectFocus(page, 'Price you paid')
  await expect(page.getByLabel('Price you paid')).toHaveValue('')
  // Cancelling returns focus to the button that opened it.
  await press(page.getByRole('button', { name: 'Cancel' }))
  await expectFocus(page, 'Mark as purchased')

  await press(page.getByRole('button', { name: 'Mark as purchased' }))
  await page.keyboard.type('75')
  await expect(
    page.getByText('You saved $25.00 compared to the $100.00 reference price'),
  ).toBeVisible()
  await press(page.getByRole('button', { name: 'Record purchase' }))
  const heading = page.getByRole('heading', { name: 'Your purchase' })
  await expect(heading).toBeVisible()
  // After saving, focus lands on the new heading rather than being lost.
  await expect(heading).toBeFocused()
})

test('keyboard only: export a backup', async ({ page }) => {
  await page.goto('/settings')
  const download = page.waitForEvent('download')
  await press(page.getByRole('button', { name: 'Export a backup' }), 'Space')
  expect((await download).suggestedFilename()).toMatch(/^snag-backup-/)
})

test('import: cancelling the confirmation keeps focus on the picker', async ({
  page,
}) => {
  await page.goto('/settings')
  const download = page.waitForEvent('download')
  await page.getByRole('button', { name: 'Export a backup' }).click()
  const path = await (await download).path()

  await page.getByLabel('Import a backup').setInputFiles(path)
  await expect(
    page.getByRole('group', { name: 'Confirm import' }),
  ).toBeVisible()
  // Nothing is replaced until the confirmation is accepted.
  await press(page.getByRole('button', { name: 'Cancel' }))
  await expect(page.getByRole('group', { name: 'Confirm import' })).toHaveCount(
    0,
  )
  await expectFocus(page, /Import a backup/)
})

test('reduced motion turns transitions off', async ({ browser }) => {
  const context = await browser.newContext({ reducedMotion: 'reduce' })
  const page = await context.newPage()
  await page.goto('/')
  const duration = await page.evaluate<string>(
    "getComputedStyle(document.querySelector('nav a')).transitionDuration",
  )
  // 0.01ms is how the stylesheet expresses "no animation".
  expect(parseFloat(duration)).toBeLessThan(0.001)
  await context.close()
})
