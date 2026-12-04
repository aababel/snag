import AxeBuilder from '@axe-core/playwright'
import { expect, test, type Locator, type Page } from '@playwright/test'

const section = (page: Page, name: string) =>
  page.locator('section', {
    has: page.getByRole('heading', { name, level: 2, exact: true }),
  })

/** Focus a control and activate it with the keyboard, as a keyboard user would. */
async function press(control: Locator, key = 'Enter') {
  await control.focus()
  await control.page().keyboard.press(key)
}

for (const scheme of ['light', 'dark'] as const) {
  test.describe(`task history (${scheme})`, () => {
    test.use({ colorScheme: scheme })

    test('reschedule, clear a date, and complete a task by keyboard', async ({
      page,
    }) => {
      await page.clock.setFixedTime(new Date(2026, 11, 3, 12, 0, 0))
      await page.goto('/')
      await expect(page.getByText(/Nothing completed yet/)).toBeVisible()

      await page.getByRole('button', { name: 'Add a task' }).click()
      await page.getByLabel('What to do').fill('Check the boots')
      await page.getByRole('button', { name: 'Add task' }).click()
      await expect(
        section(page, 'Today').getByText('Check the boots'),
      ).toBeVisible()

      const change = page.getByRole('button', {
        name: 'Change date: Check the boots',
      })
      await press(change)
      const field = page.getByLabel('New date')
      await expect(field).toBeFocused()
      await expect(field).toHaveValue('2026-12-03')
      await field.fill('2026-12-18')
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
      await field.press('Enter')

      await expect(
        section(page, 'Coming up').getByText('Check the boots'),
      ).toBeVisible()
      await expect(
        page.getByRole('button', { name: 'Dec 18, 2026, 1 of your check' }),
      ).toBeVisible()
      await expect(change).toBeFocused()

      // Into the past: it is overdue, so it is back under Today.
      await press(change)
      await page.getByLabel('New date').fill('2026-12-01')
      await press(page.getByRole('button', { name: 'Save date' }))
      await expect(
        section(page, 'Today').getByText('Check the boots'),
      ).toBeVisible()

      await press(change)
      await press(page.getByRole('button', { name: 'Clear date' }))
      await expect(
        section(page, 'No date').getByText('Check the boots'),
      ).toBeVisible()
      await expect(change).toBeFocused()

      await press(change)
      await page.keyboard.press('Escape')
      await expect(page.getByLabel('New date')).toHaveCount(0)
      await expect(change).toBeFocused()

      await press(
        page.getByRole('checkbox', { name: 'Check the boots' }),
        'Space',
      )
      await expect(
        section(page, 'Done').getByText('Completed Dec 3, 2026'),
      ).toBeVisible()
      expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])

      // Forty days on, it is older history: hidden until asked for.
      await page.clock.setFixedTime(new Date(2027, 0, 12, 12, 0, 0))
      await page.reload()
      await expect(
        page.getByText('Nothing completed in the last 30 days.'),
      ).toBeVisible()
      await press(page.getByRole('button', { name: 'Show older (1)' }))
      await expect(
        section(page, 'Done').getByText('Check the boots'),
      ).toBeVisible()
      expect(
        await page.evaluate<number>(
          'document.documentElement.scrollWidth - document.documentElement.clientWidth',
        ),
      ).toBeLessThanOrEqual(0)
    })
  })
}
