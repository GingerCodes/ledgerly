import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sentry = vi.hoisted(() => ({ init: vi.fn(), captureException: vi.fn() }))
vi.mock('@sentry/react', () => sentry)

import { initMonitoring, sentryDsn } from './monitoring'
import { reportError, setErrorReporter } from './report-error'
import { scrubEvent } from './scrub'

beforeEach(() => { sentry.init.mockClear(); sentry.captureException.mockClear() })
afterEach(() => { vi.unstubAllEnvs(); setErrorReporter(null) })

describe('sentryDsn', () => {
  it('accepts a Sentry DSN and rejects everything else', () => {
    expect(sentryDsn(' https://abc123@o4500.ingest.sentry.io/4501 ')).toBe('https://abc123@o4500.ingest.sentry.io/4501')
    expect(sentryDsn('https://abc123@o4500.ingest.us.sentry.io/4501')).not.toBeNull()
    for (const bad of [undefined, '', 'nonsense', 'http://abc@o1.ingest.sentry.io/1', 'https://o1.ingest.sentry.io/1', 'https://abc@o1.ingest.sentry.io/x']) expect(sentryDsn(bad)).toBeNull()
  })
})

describe('initMonitoring', () => {
  it('does nothing without a DSN: nothing is loaded or reported', () => {
    vi.stubEnv('VITE_SENTRY_DSN', '')
    expect(initMonitoring()).toBe(false)
    expect(sentry.init).not.toHaveBeenCalled()
    reportError(new Error('x'))
    expect(sentry.captureException).not.toHaveBeenCalled()
  })

  it('starts with privacy-first settings: no traces, no breadcrumbs, scrubbed events, expected noise ignored', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://abc@o1.ingest.sentry.io/1')
    vi.stubEnv('VITE_RELEASE_TAG', 'v2026.11.29-1')
    expect(initMonitoring()).toBe(true)
    const options = sentry.init.mock.calls[0][0]
    expect(options).toMatchObject({ dsn: 'https://abc@o1.ingest.sentry.io/1', release: 'v2026.11.29-1', tracesSampleRate: 0, maxBreadcrumbs: 0 })
    expect(options.beforeSend).toBe(scrubEvent)
    expect(options.beforeBreadcrumb()).toBeNull()
    expect(options.integrations).toBeUndefined() // no replay, no feedback widget, no tracing added
    expect(options.ignoreErrors.some((pattern: RegExp) => pattern.test('ResizeObserver loop completed'))).toBe(true)
  })

  it('lets the app report caught errors, with the component stack', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://abc@o1.ingest.sentry.io/1')
    initMonitoring()
    const error = new Error('boom')
    reportError(error, '\n  at Screen')
    expect(sentry.captureException).toHaveBeenCalledWith(error, { contexts: { react: { componentStack: '\n  at Screen' } } })
    reportError(error)
    expect(sentry.captureException).toHaveBeenLastCalledWith(error, undefined)
  })
})
