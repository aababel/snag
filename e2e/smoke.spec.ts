import { expect, test } from '@playwright/test'

test('loads the app and navigates between pages', async ({ page }) => {
  await page.goto('/')
  await expect(
    page.getByRole('heading', { name: 'Home', exact: true }),
  ).toBeVisible()

  const nav = page.getByRole('navigation', { name: 'Main' })
  await nav.getByRole('link', { name: 'Lists' }).click()
  await expect(page).toHaveURL(/\/lists$/)
  await expect(
    page.getByRole('heading', { name: 'Lists', exact: true }),
  ).toBeVisible()
})

test('theme choice persists after reload', async ({ page }) => {
  await page.goto('/settings')
  await page.getByRole('radio', { name: 'Dark' }).check()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')

  await page.reload()
  await expect(page.locator('html')).toHaveAttribute('data-theme', 'dark')
  await expect(page.getByRole('radio', { name: 'Dark' })).toBeChecked()
})
