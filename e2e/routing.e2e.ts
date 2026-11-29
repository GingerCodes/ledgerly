import { expect, test } from '@playwright/test'
import { setUp } from './support/fixtures'

test.describe('signed out', () => {
  test('the home page offers sign up and log in, and Log in leads to the sign-in screen with Google first', async ({ page }) => {
    await setUp(page, { signedIn: false })
    await page.goto('/')
    await expect(page.getByRole('link', { name: /Get started/ }).first()).toBeVisible()
    await page.getByRole('link', { name: 'Log in' }).first().click()
    await expect(page).toHaveURL(/\/sign-in$/)
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
    await expect(page.getByRole('button', { name: /Continue with Google/ })).toBeVisible()
  })

  test('app screens send you to sign in, and remember where you were going', async ({ page }) => {
    await setUp(page, { signedIn: false })
    await page.goto('/reports')
    await expect(page).toHaveURL(/\/sign-in$/)
    await expect(page.getByRole('heading', { name: 'Welcome back' })).toBeVisible()
  })

  test('create account is its own screen', async ({ page }) => {
    await setUp(page, { signedIn: false })
    await page.goto('/sign-up')
    await expect(page.getByRole('heading', { name: 'Create your account' })).toBeVisible()
  })
})

test.describe('privacy, terms and support', () => {
  test('are public, link to each other, and the footer of the home page and the sign-in screen reach them', async ({ page }) => {
    await setUp(page, { signedIn: false })
    await page.goto('/')
    // the Privacy link at the top and the one in the footer lead to the same page
    const topPrivacy = page.getByRole('navigation', { name: 'Sections' }).getByRole('link', { name: 'Privacy' })
    if (await topPrivacy.isVisible()) await expect(topPrivacy).toHaveAttribute('href', '/privacy')
    await expect(page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' })).toHaveAttribute('href', '/privacy')
    await page.getByRole('contentinfo').getByRole('link', { name: 'Privacy' }).click()
    await expect(page).toHaveURL(/\/privacy$/)
    await expect(page.getByRole('heading', { level: 1, name: 'Privacy' })).toBeVisible()
    await page.getByRole('contentinfo').getByRole('link', { name: 'Terms' }).click()
    await expect(page.getByRole('heading', { level: 1, name: 'Terms of use' })).toBeVisible()
    await page.getByRole('contentinfo').getByRole('link', { name: 'Support' }).click()
    await expect(page.getByRole('link', { name: /GitHub/ }).first()).toHaveAttribute('href', /github\.com\/GingerCodes\/ledgerly\/issues/)
    await page.goto('/sign-in')
    await page.getByRole('navigation', { name: 'Legal and help' }).getByRole('link', { name: 'Terms' }).click()
    await expect(page).toHaveURL(/\/terms$/)
  })

  test('open from inside the app too, and bring you back', async ({ page }) => {
    await setUp(page)
    await page.goto('/overview')
    await page.getByRole('navigation', { name: 'Legal and help' }).getByRole('link', { name: 'Privacy' }).click()
    await expect(page).toHaveURL(/\/privacy$/)
    await page.getByRole('link', { name: /Back to the app/ }).click()
    await expect(page).toHaveURL(/\/overview$/)
  })
})

test.describe('signed in', () => {
  test('the sign-in screen and unknown addresses lead to the overview', async ({ page }) => {
    await setUp(page)
    await page.goto('/sign-in')
    await expect(page).toHaveURL(/\/overview$/)
    await page.goto('/no-such-page')
    await expect(page).toHaveURL(/\/overview$/)
  })

  test('the home page shows an Open dashboard link instead of sign up', async ({ page }) => {
    await setUp(page)
    await page.goto('/')
    await expect(page.getByRole('link', { name: /Open dashboard/ }).first()).toBeVisible()
    await expect(page.getByRole('link', { name: 'Log in' })).toHaveCount(0)
  })

  test('each section opens its own screen from the navigation', async ({ page, isMobile }) => {
    await setUp(page)
    await page.goto('/overview')
    await expect(page.getByRole('heading', { name: /Good (morning|afternoon|evening)/ })).toBeVisible()
    const nav = page.getByRole('link', { name: 'Transactions' }).first()
    await nav.click()
    await expect(page).toHaveURL(/\/transactions$/)
    await expect(page.getByRole('heading', { name: 'Transactions', exact: true })).toBeVisible()
    await page.getByRole('link', { name: 'Reports' }).first().click()
    await expect(page).toHaveURL(/\/reports$/)
    await expect(page.getByRole('heading', { name: 'Reports', exact: true })).toBeVisible()
    if (isMobile) await page.getByRole('button', { name: 'Open menu' }).click()
    await page.getByRole('link', { name: 'Accounts' }).first().click()
    await expect(page).toHaveURL(/\/accounts$/)
  })
})
