import { expect, test } from '@playwright/test'

test('calendar: add, link to an item, check off, keep today visible, delete', async ({
  page,
}) => {
  await page.goto('/')
  await page.getByRole('heading', { level: 1, name: 'Home' }).waitFor()

  // A custom reminder for today, linked to a seed item.
  await page.getByRole('button', { name: 'Add a task' }).click()
  await page.getByLabel('What to do').fill('Look at the jeans')
  await page.getByLabel('Type').selectOption('custom')
  await page
    .getByLabel(/Item|Product/)
    .selectOption({ label: 'Revice TLC Jeans' })
  await page.getByRole('button', { name: 'Add task' }).click()
  await expect(page.getByText('Look at the jeans')).toBeVisible()
  await expect(page.getByText('My check: reminder')).toBeVisible()
  await expect(
    page
      .getByRole('listitem')
      .filter({ hasText: 'Look at the jeans' })
      .getByRole('link', { name: 'Revice TLC Jeans' }),
  ).toHaveAttribute('href', /product_seed-revice-tlc-jeans$/)

  // Picking another day must not hide a task that is due today.
  const cells = page.getByRole('button', { pressed: false }).filter({
    hasText: /^\d+$/,
  })
  await cells.last().click()
  await expect(page.getByText('Look at the jeans')).toBeVisible()
  await expect(
    page.getByRole('heading', { name: 'Today', level: 2 }),
  ).toBeVisible()

  // Check it off: it moves to Done.
  await page.getByRole('checkbox', { name: 'Look at the jeans' }).check()
  await expect(
    page
      .locator('section', { has: page.getByRole('heading', { name: 'Done' }) })
      .getByText('Look at the jeans'),
  ).toBeVisible()

  // Delete it.
  await page
    .getByRole('button', { name: 'Delete task: Look at the jeans' })
    .click()
  await expect(page.getByText('Look at the jeans')).toHaveCount(0)
})
