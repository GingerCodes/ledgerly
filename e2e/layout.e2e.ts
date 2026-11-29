import { expect, test } from '@playwright/test'
import { fitsWidth, setUp } from './support/fixtures'

const SCREENS = ['/overview', '/transactions', '/reports', '/accounts', '/settings/categories', '/settings/backups', '/settings/account']

test.describe('every screen fits the width', () => {
  for (const path of SCREENS) {
    test(`${path} has no sideways scrolling`, async ({ page }) => {
      await setUp(page)
      await page.goto(path)
      await expect(page.locator('.page-content')).toBeVisible()
      await page.waitForTimeout(300)
      expect(await fitsWidth(page)).toBe(true)
    })
  }

  test('the sign-in and home pages fit too', async ({ page }) => {
    await setUp(page, { signedIn: false })
    for (const path of ['/', '/sign-in', '/sign-up', '/privacy', '/terms', '/support']) {
      await page.goto(path)
      await page.waitForTimeout(300)
      expect(await fitsWidth(page), path).toBe(true)
    }
  })
})

test('overview summary cards: four across on a wide screen; on a phone Income and Expenses share a row and no card is left half empty', async ({ page, isMobile }) => {
  await setUp(page)
  await page.goto('/overview')
  const cards = page.locator('.metric-card')
  await expect(cards).toHaveCount(4)
  const boxes = await cards.evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width } }))
  if (isMobile) {
    expect(boxes[1].y).toBeCloseTo(boxes[2].y, 0) // Income and Expenses side by side
    expect(boxes[0].w).toBeGreaterThan(boxes[1].w * 1.8) // net worth takes the whole row
    expect(boxes[3].w).toBeGreaterThan(boxes[1].w * 1.8) // and so does Saved
  } else {
    expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1)
  }
})

test('on a phone the main sections are in the bottom bar and the rest behind the menu button', async ({ page, isMobile }) => {
  test.skip(!isMobile, 'phone layout only')
  await setUp(page)
  await page.goto('/overview')
  const bar = page.locator('.side-nav')
  await expect(bar.getByRole('link', { name: 'Overview' })).toBeVisible()
  await expect(bar.getByRole('link', { name: 'Reports' })).toBeVisible()
  await expect(bar.getByRole('link', { name: 'Accounts' })).toBeHidden()
  await page.getByRole('button', { name: 'Open menu' }).click()
  await expect(page.getByRole('link', { name: 'Accounts' }).last()).toBeVisible()
})
