import * as Sentry from '@sentry/react'
import { setErrorReporter } from './report-error'
import { scrubEvent } from './scrub'

/**
 * Error tracking with Sentry. It starts only when VITE_SENTRY_DSN holds a Sentry DSN (public, not a secret); without one
 * (local development, tests, a fork) nothing is loaded or sent. It reports uncaught errors and the errors caught by the
 * error boundaries, and nothing else: no performance traces, no session replay, no breadcrumbs, no user identity. Every
 * event passes through `scrubEvent`, which removes anything the user entered. The Privacy Policy describes this.
 */
export function sentryDsn(value: unknown = import.meta.env.VITE_SENTRY_DSN): string | null {
  return typeof value === 'string' && /^https:\/\/[^@\s]+@[^/\s]+\/\d+$/.test(value.trim()) ? value.trim() : null
}

/** Errors that are expected and not worth a report: the user is offline, a browser extension misbehaved, harmless layout notices. */
const IGNORED = [
  /ResizeObserver loop/i,
  /Failed to fetch/i,
  /Load failed/i,
  /NetworkError/i,
  /Non-Error promise rejection/i,
  /dynamically imported module/i, // a new version was deployed while the page was open: the app reloads itself
]

export function initMonitoring(): boolean {
  const dsn = sentryDsn()
  if (!dsn) return false
  Sentry.init({
    dsn,
    release: import.meta.env.VITE_RELEASE_TAG,
    environment: import.meta.env.MODE,
    tracesSampleRate: 0,
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    beforeSend: scrubEvent,
    ignoreErrors: IGNORED,
    denyUrls: [/^chrome-extension:\/\//i, /^moz-extension:\/\//i, /^safari-(web-)?extension:\/\//i, /extensions\//i],
  })
  setErrorReporter((error, componentStack) => {
    Sentry.captureException(error, componentStack ? { contexts: { react: { componentStack } } } : undefined)
  })
  return true
}
