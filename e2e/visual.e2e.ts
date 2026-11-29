import { expect, test } from '@playwright/test'
import { setUp, type Options } from './support/fixtures'

/**
 * Screenshot comparison for CSS work. Not part of CI (the pictures depend on your machine's fonts).
 *   npm run e2e:visual:update   take the pictures from the code you have now (do this on main first)
 *   npm run e2e:visual          compare your changes against them
 */
test.skip(!process.env.E2E_VISUAL, 'set E2E_VISUAL=1 (npm run e2e:visual)')

const palettes: Array<Options['palette']> = ['classic', 'aurora']
const schemes = ['light', 'dark'] as const
const signedOut = [['landing', '/'], ['signin', '/sign-in'], ['signup', '/sign-up'], ['privacy', '/privacy'], ['terms', '/terms'], ['support', '/support']] as const
const signedIn = [['overview', '/overview'], ['transactions', '/transactions'], ['accounts', '/accounts'], ['settings-categories', '/settings/categories'], ['settings-backups', '/settings/backups'], ['settings-account', '/settings/account']] as const

for (const palette of palettes) {
  for (const scheme of schemes) {
    test.describe(`${palette} ${scheme}`, () => {
      test.use({ colorScheme: scheme, reducedMotion: 'reduce' })
      const shot = async (page: import('@playwright/test').Page, name: string) => {
        await page.waitForTimeout(300)
        await expect(page).toHaveScreenshot(`${palette}-${scheme}-${name}.png`, { fullPage: true, animations: 'disabled', maxDiffPixelRatio: 0.0005 })
      }
      test('public pages', async ({ page }) => {
        await setUp(page, { signedIn: false, palette })
        for (const [name, path] of signedOut) { await page.goto(path); await shot(page, name) }
      })
      test('app screens', async ({ page }) => {
        await setUp(page, { palette })
        for (const [name, path] of signedIn) { await page.goto(path); await expect(page.locator('.page-content')).toBeVisible(); await shot(page, name) }
      })
      test('reports, picker and dialog', async ({ page }) => {
        await setUp(page, { palette })
        await page.goto('/reports')
        await page.getByRole('button', { name: /Generate report/ }).click()
        await expect(page.locator('.report-metrics')).toBeVisible()
        await shot(page, 'reports')
        await page.locator('.range-trigger').click()
        await shot(page, 'reports-picker')
        await page.goto('/overview')
        await page.locator('.add-main').click()
        await expect(page.getByRole('dialog')).toBeVisible()
        await shot(page, 'add-dialog')
      })
    })
  }
}
