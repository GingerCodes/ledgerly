import { defineConfig, devices } from '@playwright/test'

/** The e2e tests run the real production build against a fake Supabase (every network call is answered by the tests). */
const PORT = 4173
const fakeEnv = { SB_URL: 'https://e2e.supabase.co', SB_ANON_KEY: 'e2e-anon-key' }

export default defineConfig({
  testDir: './e2e',
  testMatch: '**/*.e2e.ts',
  fullyParallel: true,
  forbidOnly: !!process.env.CI,
  retries: process.env.CI ? 1 : 0,
  maxFailures: process.env.CI ? 5 : 0, // if something is badly broken, fail in a minute rather than after every test has timed out
  reporter: process.env.CI ? [['list'], ['html', { open: 'never' }]] : 'list',
  // Screenshot baselines are made on your own machine (`npm run e2e:visual:update`) and never committed: fonts differ between systems.
  snapshotPathTemplate: 'e2e/__visual__/{projectName}/{arg}{ext}',
  use: {
    baseURL: `http://localhost:${PORT}`,
    timezoneId: 'Asia/Kolkata', // the same dates and hours on every machine
    locale: 'en-IN',
    reducedMotion: 'reduce', // no animations, so positions and screenshots are steady when the tests look
    serviceWorkers: 'block', // the app's offline cache would answer requests before the tests can
    trace: 'retain-on-failure',
  },
  projects: [
    { name: 'desktop', use: { ...devices['Desktop Chrome'], viewport: { width: 1280, height: 900 } } },
    { name: 'phone', use: { ...devices['Pixel 7'] } },
  ],
  webServer: {
    command: `npm run build && npx vite preview --port ${PORT} --strictPort`,
    url: `http://localhost:${PORT}`,
    env: fakeEnv,
    reuseExistingServer: !process.env.CI,
    timeout: 120_000,
  },
})
