import * as Sentry from '@sentry/react'
import { useEffect } from 'react'
import { createRoutesFromChildren, matchRoutes, Routes, useLocation, useNavigationType } from 'react-router'
import { setErrorReporter } from './report-error'
import { scrubEvent, scrubSpan } from './scrub'
import { setTrackedRoutes } from './tracked-routes'

/**
 * Error and performance tracking with Sentry. It starts only when VITE_SENTRY_DSN holds a Sentry DSN (public, not a
 * secret); without one (local development, tests, a fork) nothing is loaded or sent. It reports uncaught errors, the errors
 * caught by the error boundaries, and a sample of performance traces (page loads, moves between screens, requests to our
 * own services). No session replay, no breadcrumbs, no user identity, no interaction (click) spans. Every event and trace
 * passes through `scrubEvent` / `scrubSpan`, which remove anything the user entered. The Privacy Policy describes this.
 */
/** Share of page loads and screen changes that are traced in production; everything is traced while developing so it can be checked. */
export const PRODUCTION_TRACE_RATE = 0.1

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
    integrations: [
      Sentry.reactRouterBrowserTracingIntegration({
        useEffect,
        useLocation,
        useNavigationType,
        createRoutesFromChildren,
        matchRoutes,
        enableInp: false, // interaction spans carry the element that was clicked
        linkPreviousTrace: 'off',
        ignoreResourceSpans: ['resource.script', 'resource.css', 'resource.img', 'resource.other'], // our own files: noise
      }),
    ],
    tracesSampleRate: import.meta.env.DEV ? 1 : PRODUCTION_TRACE_RATE,
    tracePropagationTargets: [], // no trace headers are added to any request: nothing leaves the app except the reports
    maxBreadcrumbs: 0,
    beforeBreadcrumb: () => null,
    beforeSend: scrubEvent,
    beforeSendSpan: scrubSpan, // traces are streamed as spans, so this (not beforeSendTransaction) is where they are scrubbed
    ignoreErrors: IGNORED,
    denyUrls: [/^chrome-extension:\/\//i, /^moz-extension:\/\//i, /^safari-(web-)?extension:\/\//i, /extensions\//i],
  })
  // Names each screen's trace by its route. Must be set before the app first renders (main.tsx waits for this).
  setTrackedRoutes(Sentry.wrapReactRouterRouting(Routes))
  setErrorReporter((error, componentStack) => {
    Sentry.captureException(error, componentStack ? { contexts: { react: { componentStack } } } : undefined)
  })
  return true
}
