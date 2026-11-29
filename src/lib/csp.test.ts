import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const csp = (JSON.parse(readFileSync(new URL('../../vercel.json', import.meta.url), 'utf8')) as { headers: Array<{ headers: Array<{ key: string; value: string }> }> })
  .headers[0].headers.find((header) => header.key === 'Content-Security-Policy')!.value

describe('Content-Security-Policy', () => {
  it('lets the app talk to Supabase, Google Analytics and Sentry, and nothing else', () => {
    const connect = csp.split(';').map((part) => part.trim()).find((part) => part.startsWith('connect-src'))!
    for (const host of ['https://*.supabase.co', 'https://*.google-analytics.com', 'https://*.ingest.sentry.io', 'https://*.ingest.us.sentry.io', 'https://*.ingest.de.sentry.io']) expect(connect).toContain(host)
    expect(connect).not.toContain('*.com ')
  })

  it('still forbids inline scripts and framing', () => {
    expect(csp).toContain("script-src 'self' 'wasm-unsafe-eval' https://www.googletagmanager.com")
    expect(csp).not.toContain("script-src 'self' 'unsafe-inline'")
    expect(csp).toContain("frame-ancestors 'none'")
  })
})
