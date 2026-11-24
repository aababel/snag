import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Page } from '@playwright/test'

const LIST = '/lists/list_christmas-2026'
const UGG = `${LIST}/products/product_seed-ugg-classic-ultra-mini-platform`

const routes: [string, string][] = [
  ['home', '/'],
  ['lists', '/lists'],
  ['list detail', LIST],
  ['product detail', UGG],
  ['add item form', `${LIST}/products/new`],
  ['old calendar address (redirects)', '/calendar'],
  ['purchases', '/purchases'],
  ['settings', '/settings'],
  ['unknown page', '/nowhere'],
]

async function expectNoViolations(page: Page) {
  const results = await new AxeBuilder({ page })
    .withTags(['wcag2a', 'wcag2aa', 'wcag21a', 'wcag21aa'])
    .analyze()
  // Readable failure output: rule, impact, and the offending elements.
  const summary = results.violations.map((v) => ({
    rule: v.id,
    impact: v.impact,
    nodes: v.nodes.map((n) => n.target.join(' ')),
  }))
  expect(summary).toEqual([])
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`axe (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    for (const [name, path] of routes) {
      test(`${name} has no violations`, async ({ page }) => {
        await page.goto(path)
        await expect(page.locator('main h1')).toBeVisible()
        await expectNoViolations(page)
      })
    }

    test('product page with price history, chart, and purchase form', async ({
      page,
    }) => {
      await page.goto(UGG)
      for (const [price, date] of [
        ['170', '2026-11-01'],
        ['150', '2026-11-12'],
      ]) {
        await page.getByLabel('Price you saw').fill(price)
        await page.getByLabel('Date you saw it').fill(date)
        await page.getByRole('button', { name: 'Save price' }).click()
        await expect(
          page.getByRole('status').filter({ hasText: 'Price saved.' }),
        ).toHaveText('Price saved.')
      }
      await page.getByRole('button', { name: 'Mark as purchased' }).click()
      await expect(page.getByLabel('Price you paid')).toBeVisible()
      await page.getByLabel('Price you paid').fill('140')
      await expect(page.getByText(/You saved \$/)).toBeVisible()
      await expectNoViolations(page)
    })

    test('suggested target: shown on a new item and asked for on an existing one', async ({
      page,
    }) => {
      await page.goto(`${LIST}/products/new`)
      await page.getByLabel('Reference price').fill('200')
      await expect(page.getByText('Suggested target')).toBeVisible()
      await expectNoViolations(page)

      await page.goto(UGG)
      await page.getByRole('button', { name: 'Suggest a target' }).click()
      await expect(page.getByText('Suggested target')).toBeVisible()
      await expectNoViolations(page)
    })

    test('form errors are tied to their fields and not color alone', async ({
      page,
    }) => {
      await page.goto(`${LIST}/products/new`)
      await page.getByRole('button', { name: 'Add item' }).click()
      const name = page.getByLabel('Name', { exact: true })
      await expect(name).toHaveAttribute('aria-invalid', 'true')
      const describedBy = await name.getAttribute('aria-describedby')
      expect(describedBy).toBeTruthy()
      const message = page.locator(`[id="${describedBy}"]`)
      await expect(message).toBeVisible()
      await expect(message).not.toBeEmpty() // the error is words, not just a red border
      await expectNoViolations(page)
    })

    test('Home with tasks and the task form', async ({ page }) => {
      await page.goto('/')
      await page.getByRole('button', { name: 'Add a task' }).click()
      await page.getByLabel('What to do').fill('Look at the UGGs')
      await page.getByRole('button', { name: 'Add task' }).click()
      await page.getByRole('button', { name: 'Add a task' }).click()
      await page.getByLabel('What to do').fill('Sale event')
      await page.getByLabel('Type').selectOption('promotion')
      await page.getByLabel(/Where did the retailer/).fill('Retailer email')
      await page.getByRole('button', { name: 'Add task' }).click()
      await expect(page.getByText('Source: Retailer email')).toBeVisible()
      await page.getByRole('button', { name: 'Add a task' }).click()
      await expectNoViolations(page)
    })
  })
}
