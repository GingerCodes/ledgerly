import { expect, test } from '@playwright/test'
import { fitsWidth, setUp } from './support/fixtures'

test('filters transactions by account and retains the selection on reload', async ({ page }) => {
  await setUp(page)
  await page.goto('/transactions?account=SB1')
  const account = page.getByRole('combobox', { name: 'Account' })
  await expect(account).toHaveValue('account:SB1')
  await expect(page.getByText('Dinner')).toHaveCount(0)
  await expect(page.getByText('Salary').first()).toBeVisible()

  await account.selectOption('account:CASH')
  await expect(page).toHaveURL(/account=CASH/)
  await expect(page.getByText('Dinner')).toBeVisible()
  await expect(page.getByText('Salary')).toHaveCount(0)
  await page.reload()
  await expect(account).toHaveValue('account:CASH')
  await expect(page.getByText('Dinner')).toBeVisible()
})

test('overview and account controls fit small phone and tablet widths', async ({ page }) => {
  await setUp(page)
  for (const width of [320, 820]) {
    await page.setViewportSize({ width, height: 900 })
    for (const path of ['/overview', '/transactions']) {
      await page.goto(path)
      await expect(page.locator('.page-content')).toBeVisible()
      expect(await fitsWidth(page), `${path} at ${width}px`).toBe(true)
      if (path === '/overview') {
        const totalFits = await page.locator('.net-worth-summary > strong').evaluate((element) => element.scrollWidth <= element.clientWidth)
        expect(totalFits, `net worth amount at ${width}px`).toBe(true)
        // On phones the breakdown is collapsed; open it so the rows have a real size to measure.
        const toggle = page.getByRole('button', { name: 'View breakdown' })
        if (await toggle.isVisible()) await toggle.click()
        await expect(page.locator('.net-worth-breakdown dl > div').first()).toBeVisible()
        const rowsFit = await page.locator('.net-worth-breakdown dl > div').evaluateAll((rows) => rows.every((row) => {
          const label = row.querySelector('dt')?.getBoundingClientRect()
          const amount = row.querySelector('dd')?.getBoundingClientRect()
          const bounds = row.getBoundingClientRect()
          return !!label && !!amount && (label.right <= amount.left || label.bottom <= amount.top) && amount.right <= bounds.right
        }))
        expect(rowsFit, `balance labels and amounts at ${width}px`).toBe(true)
      }
    }
  }
})
