import type { BrowserOptions, ErrorEvent } from '@sentry/react'

type StreamedSpan = Parameters<NonNullable<BrowserOptions['beforeSendSpan']>>[0]

/**
 * Error reports are always on, so they must never carry what the user entered. Nothing financial belongs in an error
 * report: these functions remove personal and financial detail before an event leaves the browser (Sentry's `beforeSend`).
 */

/** Masks amounts, masked account numbers and any run of three or more digits (which also covers ids, dates, phone numbers). */
export function scrubText(text: string): string {
  return text
    .replace(/₹\s?[\d,.]+/g, '₹#')
    .replace(/•+\s*\d+/g, '••••')
    .replace(/\d[\d,.\s]{1,}\d/g, (run) => (run.replace(/\D/g, '').length >= 3 ? '#' : run))
    .replace(/\d{3,}/g, '#')
    .replace(/[\w.+-]+@[\w-]+\.[\w.-]+/g, '[email]')
}

/** Keeps only where in the app it happened: the path of a screen, never the address's query, hash or user details. */
export function scrubUrl(url: string): string {
  try {
    const { origin, pathname } = new URL(url)
    return `${origin}${pathname}`
  } catch {
    return ''
  }
}

/** What stays in a report: the error type and its (scrubbed) message, the stack trace, the screen, the app version and the browser. */
export function scrubEvent(event: ErrorEvent): ErrorEvent {
  delete event.user
  delete event.breadcrumbs
  delete event.server_name
  delete event.extra
  if (event.message) event.message = scrubText(event.message)
  for (const value of event.exception?.values ?? []) {
    if (value.value) value.value = scrubText(value.value)
  }
  if (event.request) {
    event.request = event.request.url ? { url: scrubUrl(event.request.url) } : {}
  }
  if (event.tags) delete event.tags.url
  if (event.transaction) event.transaction = scrubUrl(`https://ledgerly.invalid${event.transaction}`).replace('https://ledgerly.invalid', '')
  return event
}

/**
 * Performance traces (a page load, a move between screens, a request to our own services) are sent as spans. They get the
 * same treatment as errors: only timings, the name of the screen or request, and its status stay. A span keeps an
 * allow-list of its attributes; anything else (script locations, locale, device details, the element that was largest or
 * clicked) is dropped, and any address loses its query and hash.
 */
const KEEP_ATTRIBUTE_PREFIXES = ['sentry.', 'http.', 'network.protocol.', 'browser.web_vital.', 'browser.paint.', 'browser.navigation.', 'browser.performance.']
const KEEP_ATTRIBUTES = new Set(['type', 'react.version', 'user_agent.original', 'server.address', 'server.port', 'url.path', 'url.template', 'url.scheme', 'url.domain', 'url.full'])

const withoutQueries = (text: string) => text.replace(/https?:\/\/[^\s"')]+/g, (url: string) => scrubUrl(url) || '[url]')
/** Attributes that hold a screen or address name, where a masked number is still worth masking (versions and ids are left alone). */
const NAME_ATTRIBUTES = /^(url\.(path|template|full)|sentry\.(transaction|segment\.name))$/

export function scrubSpan(span: StreamedSpan): StreamedSpan {
  span.name = scrubText(withoutQueries(span.name))
  const kept: Record<string, unknown> = {}
  for (const [key, value] of Object.entries(span.attributes ?? {})) {
    const allowed = KEEP_ATTRIBUTES.has(key) || KEEP_ATTRIBUTE_PREFIXES.some((prefix) => key.startsWith(prefix))
    if (!allowed || key.endsWith('.element') || key.includes('.header.')) continue // headers (referer, cookies) are never sent
    kept[key] = typeof value !== 'string' ? value : NAME_ATTRIBUTES.test(key) ? scrubText(withoutQueries(value)) : withoutQueries(value)
  }
  span.attributes = kept
  delete span.links
  return span
}
