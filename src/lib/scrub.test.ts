import type { ErrorEvent } from '@sentry/react'
import { describe, expect, it } from 'vitest'
import { scrubEvent, scrubText, scrubUrl } from './scrub'

describe('scrubText', () => {
  it('masks rupee amounts, masked account numbers, long numbers and emails, and leaves ordinary words alone', () => {
    expect(scrubText('Not enough balance in HDFC •••• 1234 to fund this deposit.')).toBe('Not enough balance in HDFC •••• to fund this deposit.')
    expect(scrubText('Paid ₹1,23,456.00 to account 50100123451234')).toBe('Paid ₹# to account #')
    expect(scrubText('call 98765 43210 or mail alex@example.com')).toBe('call # or mail [email]')
    expect(scrubText('Transaction 2026-11-20 failed')).toBe('Transaction #-11-20 failed')
    expect(scrubText('Cannot read properties of undefined (reading "id")')).toBe('Cannot read properties of undefined (reading "id")')
  })

  it('keeps short numbers that are part of the error (line numbers, counts of two digits)', () => {
    expect(scrubText('expected 2 items, got 12')).toBe('expected 2 items, got 12')
  })
})

describe('scrubUrl', () => {
  it('keeps the screen and drops the query, the hash and any credentials', () => {
    expect(scrubUrl('https://ledgerly.example/reports?from=2026-01-01&token=abc#section')).toBe('https://ledgerly.example/reports')
    expect(scrubUrl('https://user:pass@ledgerly.example/overview')).toBe('https://ledgerly.example/overview')
    expect(scrubUrl('not a url')).toBe('')
  })
})

describe('scrubEvent', () => {
  const event = (): ErrorEvent => ({
    type: undefined,
    message: 'Saved ₹500 for account 12345678',
    user: { id: 'u1', email: 'a@b.co', ip_address: '1.2.3.4' },
    breadcrumbs: [{ message: 'clicked Rent 18000' }],
    server_name: 'host',
    extra: { amount: 500 },
    tags: { url: 'https://x/?a=1', release: 'v1' },
    transaction: '/transactions',
    request: { url: 'https://ledgerly.example/transactions?search=salary', headers: { Cookie: 'sb=secret', 'User-Agent': 'x' }, cookies: { sb: 'secret' }, query_string: 'search=salary', data: { amount: 5 } },
    exception: {
      values: [{
        type: 'Error',
        value: 'Not enough balance in HDFC •••• 1234',
        stacktrace: { frames: [{ filename: 'https://ledgerly.example/assets/index-abc.js', lineno: 10, colno: 5, function: 'save' }] },
      }],
    },
  })

  it('removes the user, breadcrumbs, request details, extra data and the url tag', () => {
    const scrubbed = scrubEvent(event())
    expect(scrubbed.user).toBeUndefined()
    expect(scrubbed.breadcrumbs).toBeUndefined()
    expect(scrubbed.extra).toBeUndefined()
    expect(scrubbed.server_name).toBeUndefined()
    expect(scrubbed.tags).toEqual({ release: 'v1' })
    expect(scrubbed.request).toEqual({ url: 'https://ledgerly.example/transactions' })
  })

  it('scrubs the message and the exception text but keeps the stack trace and the error type', () => {
    const scrubbed = scrubEvent(event())
    expect(scrubbed.message).toBe('Saved ₹# for account #')
    expect(scrubbed.exception?.values?.[0].value).toBe('Not enough balance in HDFC ••••')
    expect(scrubbed.exception?.values?.[0].type).toBe('Error')
    expect(scrubbed.exception?.values?.[0].stacktrace?.frames?.[0]).toMatchObject({ lineno: 10, function: 'save' })
    expect(scrubbed.transaction).toBe('/transactions')
  })

  it('copes with a bare event', () => {
    expect(scrubEvent({ type: undefined })).toEqual({ type: undefined })
  })
})
