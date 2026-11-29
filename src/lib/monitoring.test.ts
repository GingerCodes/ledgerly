import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const sentry = vi.hoisted(() => ({
  init: vi.fn(),
  captureException: vi.fn(),
  reactRouterBrowserTracingIntegration: vi.fn((options: unknown) => ({ name: 'tracing', options })),
  wrapReactRouterRouting: vi.fn((component: unknown) => ({ wrapped: component })),
}))
vi.mock('@sentry/react', () => sentry)

import { initMonitoring, PRODUCTION_TRACE_RATE, sentryDsn } from './monitoring'
import { reportError, setErrorReporter } from './report-error'
import { scrubEvent, scrubSpan } from './scrub'
import { setTrackedRoutes, trackedRoutes } from './tracked-routes'
import { Routes } from 'react-router'

beforeEach(() => { sentry.init.mockClear(); sentry.captureException.mockClear(); sentry.reactRouterBrowserTracingIntegration.mockClear(); sentry.wrapReactRouterRouting.mockClear() })
afterEach(() => { vi.unstubAllEnvs(); setErrorReporter(null); setTrackedRoutes(null) })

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

  it('starts with privacy-first settings: no breadcrumbs, scrubbed events and traces, expected noise ignored', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://abc@o1.ingest.sentry.io/1')
    vi.stubEnv('VITE_RELEASE_TAG', 'v2026.11.29-1')
    expect(initMonitoring()).toBe(true)
    const options = sentry.init.mock.calls[0][0]
    expect(options).toMatchObject({ dsn: 'https://abc@o1.ingest.sentry.io/1', release: 'v2026.11.29-1', maxBreadcrumbs: 0 })
    expect(options.beforeSend).toBe(scrubEvent)
    expect(options.beforeSendSpan).toBe(scrubSpan)
    expect(options.beforeSendTransaction).toBeUndefined() // ignored by the SDK when spans are streamed
    expect(options.beforeBreadcrumb()).toBeNull()
    expect(options.integrations).toHaveLength(1) // routing-aware tracing only: no replay, no feedback widget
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

  it('traces page loads and screen changes by route, without interaction spans, resource spans or trace headers', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://abc@o1.ingest.sentry.io/1')
    initMonitoring()
    const tracing = sentry.reactRouterBrowserTracingIntegration.mock.calls[0][0] as Record<string, unknown> & { ignoreResourceSpans: string[] }
    expect(tracing).toMatchObject({ enableInp: false, linkPreviousTrace: 'off' })
    expect(tracing.ignoreResourceSpans).toContain('resource.script')
    for (const hook of ['useEffect', 'useLocation', 'useNavigationType', 'createRoutesFromChildren', 'matchRoutes']) expect(typeof tracing[hook]).toBe('function')
    const options = sentry.init.mock.calls[0][0]
    expect(options.tracePropagationTargets).toEqual([]) // nothing is added to requests to other services
    expect(options.tracesSampleRate).toBeGreaterThan(0)
    expect(options.tracesSampleRate).toBeLessThanOrEqual(1)
  })

  it('samples a tenth of traces in production, and every trace while developing', () => {
    vi.stubEnv('VITE_SENTRY_DSN', 'https://abc@o1.ingest.sentry.io/1')
    vi.stubEnv('DEV', false)
    initMonitoring()
    expect(sentry.init.mock.calls[0][0].tracesSampleRate).toBe(PRODUCTION_TRACE_RATE)
    expect(PRODUCTION_TRACE_RATE).toBe(0.1)
    sentry.init.mockClear()
    vi.stubEnv('DEV', true)
    initMonitoring()
    expect(sentry.init.mock.calls[0][0].tracesSampleRate).toBe(1)
  })

  it('swaps in the route-aware <Routes> only once started', () => {
    expect(trackedRoutes()).toBe(Routes)
    vi.stubEnv('VITE_SENTRY_DSN', 'https://abc@o1.ingest.sentry.io/1')
    initMonitoring()
    expect(sentry.wrapReactRouterRouting).toHaveBeenCalledWith(Routes)
    expect(trackedRoutes()).toEqual({ wrapped: Routes })
  })
})
