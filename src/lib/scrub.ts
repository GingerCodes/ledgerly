import type { ErrorEvent } from '@sentry/react'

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
