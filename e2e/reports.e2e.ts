import { expect, test } from '@playwright/test'
import { setUp } from './support/fixtures'

test('an income report for last month, and the Expenses/Income switch re-runs it', async ({ page }) => {
  await setUp(page)
  await page.goto('/reports')
  await page.getByRole('radio', { name: 'Income' }).click()
  await page.locator('.range-trigger').click()
  await page.getByRole('radio', { name: 'Last month' }).click()
  await expect(page.locator('.range-trigger')).toContainText('1 Oct 2026 – 31 Oct 2026')
  await expect(page.getByRole('dialog', { name: 'Period' })).toBeHidden()

  await page.getByRole('button', { name: /Generate report/ }).click()
  await expect(page.getByText('Total income')).toBeVisible()
  await expect(page.getByText('₹95,000.00').first()).toBeVisible()

  await page.getByRole('radio', { name: 'Expenses' }).click() // no need to press Generate again
  await expect(page.getByText('Total expenses')).toBeVisible()
  await expect(page.getByText('Rent').first()).toBeVisible()
})

test('the period picker offers the quick ranges and exact dates', async ({ page }) => {
  await setUp(page)
  await page.goto('/reports')
  await page.locator('.range-trigger').click()
  for (const name of ['This week', 'Last week', 'This month', 'Last month', 'Last 3 months', 'Year to date', 'Last FY', 'Custom']) {
    await expect(page.getByRole('radio', { name })).toBeVisible()
  }
  await page.getByRole('radio', { name: 'Custom' }).click()
  await expect(page.getByLabel('From')).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(page.getByRole('radio', { name: 'Custom' })).toBeHidden()
})

test('the transactions list narrows by type', async ({ page }) => {
  await setUp(page)
  await page.goto('/transactions')
  await expect(page.getByText('Cab to airport')).toBeVisible()
  await page.getByRole('radio', { name: 'Income' }).click()
  await expect(page.getByText('Cab to airport')).toBeHidden()
  await expect(page.getByText('Salary').first()).toBeVisible()
})
