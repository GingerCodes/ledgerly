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

test('overview summary cards fit on wide screens and phones', async ({ page, isMobile }) => {
  await setUp(page)
  await page.goto('/overview')
  const cards = page.locator('.metric-card')
  await expect(cards).toHaveCount(3)
  const netWorth = cards.first()
  const boxes = await cards.evaluateAll((nodes) => nodes.map((node) => { const r = node.getBoundingClientRect(); return { x: r.x, y: r.y, w: r.width } }))
  if (isMobile) {
    expect(boxes[1].y).toBeCloseTo(boxes[2].y, 0) // Income and Expenses side by side
    expect(boxes[0].w).toBeGreaterThan(boxes[1].w * 1.8) // net worth takes the whole row
  } else {
    expect(new Set(boxes.map((box) => Math.round(box.y))).size).toBe(1)
    expect(boxes[0].y).toBeCloseTo(boxes[2].y, 0)
    expect(boxes[0].w).toBeGreaterThan(boxes[1].w * 1.8)
  }
  await expect(netWorth.locator('.sparkline')).toHaveCount(0)
  await expect(netWorth.locator('.net-worth-breakdown dd')).toHaveCount(3)
  await expect(netWorth.locator('.net-worth-breakdown')).toBeVisible()
  if (isMobile) await expect(netWorth.getByRole('button', { name: 'View breakdown' })).toBeVisible()
  else await expect(netWorth.locator('.net-worth-breakdown-content')).toBeVisible()
  expect(await fitsWidth(page)).toBe(true)
})

test('net worth breakdown fits narrow and tablet screens', async ({ page }) => {
  await setUp(page)
  for (const width of [320, 420, 421, 768, 1280]) {
    await page.setViewportSize({ width, height: 900 })
    await page.goto('/overview')
    const breakdown = page.locator('.net-worth-breakdown')
    const content = breakdown.locator('.net-worth-breakdown-content')
    await expect(breakdown).toBeVisible()
    if (width <= 420) {
      const toggle = breakdown.getByRole('button', { name: 'View breakdown' })
      await expect(toggle).toHaveAttribute('aria-expanded', 'false')
      await expect(content).toBeHidden()
      await toggle.focus()
      await page.keyboard.press('Enter')
      await expect(breakdown.getByRole('button', { name: 'Hide breakdown' })).toHaveAttribute('aria-expanded', 'true')
      await expect(content).toBeVisible()
    } else {
      await expect(breakdown.locator('.net-worth-toggle')).toBeHidden()
      await expect(content).toBeVisible()
    }
    expect(await fitsWidth(page)).toBe(true)
    const summaryBox = await page.locator('.net-worth-summary').boundingBox()
    const breakdownBox = await breakdown.boundingBox()
    expect(summaryBox).not.toBeNull()
    expect(breakdownBox).not.toBeNull()
    if (summaryBox && breakdownBox) {
      if (width <= 420) expect(breakdownBox.y).toBeGreaterThanOrEqual(summaryBox.y + summaryBox.height)
      else expect(breakdownBox.x).toBeGreaterThanOrEqual(summaryBox.x + summaryBox.width)
    }
    const rowsFit = await breakdown.locator('dl > div').evaluateAll((rows) => rows.every((row) => {
      const bounds = row.getBoundingClientRect()
      const label = row.querySelector('dt')?.getBoundingClientRect()
      const amount = row.querySelector('dd')?.getBoundingClientRect()
      return !!label && !!amount && label.right <= amount.left && amount.right <= bounds.right
    }))
    expect(rowsFit, `breakdown rows at ${width}px`).toBe(true)
    if (width <= 420) {
      await breakdown.getByRole('button', { name: 'Hide breakdown' }).click()
      await expect(content).toBeHidden()
      await expect(breakdown.getByRole('button', { name: 'View breakdown' })).toHaveAttribute('aria-expanded', 'false')
    }
  }
})

test('breakdown remains visible when resizing from a collapsed phone to a wider layout', async ({ page }) => {
  await setUp(page)
  await page.setViewportSize({ width: 320, height: 900 })
  await page.goto('/overview')
  const content = page.locator('.net-worth-breakdown-content')
  await expect(content).toBeHidden()
  await page.setViewportSize({ width: 421, height: 900 })
  await expect(content).toBeVisible()
  await page.setViewportSize({ width: 320, height: 900 })
  await expect(content).toBeHidden()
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
