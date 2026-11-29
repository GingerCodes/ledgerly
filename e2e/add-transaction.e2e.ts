import { expect, test } from '@playwright/test'
import { setUp } from './support/fixtures'

interface Changes { changes: { transactions: { upsert: Array<Record<string, unknown>> } } }

test('adding a transaction takes an amount, one category tap and Add', async ({ page }) => {
  const { saved } = await setUp(page)
  await page.goto('/overview')
  await page.locator('.add-main').click()
  const dialog = page.getByRole('dialog', { name: 'Add transaction' })
  await expect(dialog).toBeVisible()
  await expect(dialog.getByLabel('Amount (INR)')).toBeFocused()

  await page.keyboard.type('349.50')
  await dialog.getByRole('radio', { name: 'Rent' }).click()
  await dialog.getByRole('button', { name: 'Add transaction' }).click()

  await expect(dialog).toBeHidden()
  expect(saved).toHaveLength(1)
  const [row] = (saved[0] as unknown as Changes).changes.transactions.upsert
  expect(row).toMatchObject({ type: 'expense', amount_paise: 34950, category_id: 'rent', description: 'Rent' })
  await expect(page.getByText('Transaction added.')).toBeVisible()
})

test('Save & add another keeps the form open, says what was added, and clears the amount', async ({ page }) => {
  const { saved } = await setUp(page)
  await page.goto('/overview')
  await page.locator('.add-main').click()
  const dialog = page.getByRole('dialog', { name: 'Add transaction' })
  await page.keyboard.type('75')
  await dialog.getByLabel('What was this for?').fill('Tea')
  await dialog.getByRole('button', { name: 'Save & add another' }).click()
  await expect(dialog.getByRole('status')).toContainText('Added ₹75.00')
  await expect(dialog.getByLabel('Amount (INR)')).toHaveValue('')
  await expect(dialog.getByLabel('Amount (INR)')).toBeFocused()
  expect(saved).toHaveLength(1)
})

test('Escape closes the dialog and focus goes back to the button that opened it', async ({ page }) => {
  await setUp(page)
  await page.goto('/reports')
  const opener = page.locator('.add-main')
  await opener.focus()
  await page.keyboard.press('Enter')
  const dialog = page.getByRole('dialog')
  await expect(dialog).toBeVisible()
  await page.keyboard.press('Escape')
  await expect(dialog).toBeHidden()
  await expect(opener).toBeFocused()
})

test('keyboard focus stays inside the open dialog', async ({ page, isMobile }) => {
  test.skip(isMobile, 'needs a keyboard')
  await setUp(page)
  await page.goto('/overview')
  await page.locator('.add-main').click()
  for (let i = 0; i < 30; i++) {
    await page.keyboard.press('Tab')
    expect(await page.evaluate(() => !!document.activeElement?.closest('[role="dialog"]'))).toBe(true)
  }
})

test('the form is a bottom sheet on a phone and a centred dialog on a wide screen', async ({ page, isMobile }) => {
  await setUp(page)
  await page.goto('/overview')
  await page.locator('.add-main').click()
  const box = await page.getByRole('dialog').boundingBox()
  const viewport = page.viewportSize()!
  expect(box).not.toBeNull()
  if (isMobile) {
    expect(Math.round(box!.y + box!.height)).toBe(viewport.height) // sits on the bottom edge
    expect(Math.round(box!.width)).toBe(viewport.width)
  } else {
    expect(box!.y).toBeGreaterThan(0)
    expect(box!.y + box!.height).toBeLessThan(viewport.height)
  }
  await expect(page.getByRole('button', { name: 'Add transaction' }).last()).toBeInViewport()
})

test('choosing Add while editing starts a fresh form', async ({ page }) => {
  await setUp(page)
  await page.goto('/transactions')
  await page.getByRole('button', { name: 'Edit Groceries' }).first().click()
  const dialog = page.getByRole('dialog', { name: 'Edit transaction' })
  await expect(dialog.getByLabel('Amount (INR)')).toHaveValue('2250.00')
  await page.locator('.add-main').dispatchEvent('click') // the page behind the dialog is inert for real clicks
  await expect(page.getByRole('dialog', { name: 'Add transaction' })).toBeVisible()
  await expect(page.getByLabel('Amount (INR)')).toHaveValue('')
})
