import type { ErrorEvent } from '@sentry/react'
import { describe, expect, it } from 'vitest'
import { scrubEvent, scrubSpan, scrubText, scrubUrl } from './scrub'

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

describe('scrubSpan', () => {
  const span = (overrides: Record<string, unknown> = {}) => ({
    trace_id: 'a'.repeat(32), span_id: 'b'.repeat(16), name: '/settings/backups', start_timestamp: 1, end_timestamp: 2, status: 'ok', is_segment: true,
    attributes: {
      'sentry.op': 'pageload', 'sentry.origin': 'auto.pageload.react.reactrouter', 'sentry.release': 'v2026.11.29-1', 'sentry.sdk.name': 'sentry.javascript.react', 'sentry.sdk.version': '11.20.0',
      'http.request.header.referer': 'https://ledgerly.example/reports?from=2026-01-01', 'http.response.header.set-cookie': 'sb=secret',
      'url.full': 'https://ledgerly.example/reports?from=2026-01-01#x', 'url.path': '/reports', 'url.template': '/reports',
      'http.request.method': 'POST', 'http.response.status_code': 200, 'browser.web_vital.lcp.value': 536.7, 'user_agent.original': 'Mozilla/5.0',
      'browser.web_vital.lcp.element': 'button#pay-rent', 'code.file.path': 'https://ledgerly.example/assets/index.js', 'browser.script.invoker': 'x',
      'culture.locale': 'en-IN', 'culture.timezone': 'Asia/Kolkata', 'device.memory.estimated_capacity': 16, 'network.connection.rtt': 50, 'body': '{"amount":500}',
    },
    links: [{ trace_id: 'c'.repeat(32), span_id: 'd'.repeat(16) }],
    ...overrides,
  }) as unknown as Parameters<typeof scrubSpan>[0]

  it('keeps timings, the screen or request name, the status and the release, and drops everything else', () => {
    const scrubbed = scrubSpan(span())
    expect(Object.keys(scrubbed.attributes).sort()).toEqual([
      'browser.web_vital.lcp.value', 'http.request.method', 'http.response.status_code', 'sentry.op', 'sentry.origin', 'sentry.release', 'sentry.sdk.name',
      'sentry.sdk.version', 'url.full', 'url.path', 'url.template', 'user_agent.original',
    ])
    expect(scrubbed.attributes['sentry.release']).toBe('v2026.11.29-1') // versions are not numbers to mask
    expect(scrubbed.attributes['sentry.sdk.version']).toBe('11.20.0')
    expect(scrubbed.name).toBe('/settings/backups')
    expect(scrubbed.start_timestamp).toBe(1)
    expect(scrubbed.end_timestamp).toBe(2)
    expect(scrubbed.links).toBeUndefined()
  })

  it('removes the query and hash from addresses and masks numbers in names', () => {
    const scrubbed = scrubSpan(span({ name: 'POST https://abc.supabase.co/rest/v1/rpc/finance_apply_changes?select=1' }))
    expect(scrubbed.name).toBe('POST https://abc.supabase.co/rest/v1/rpc/finance_apply_changes')
    expect(scrubbed.attributes['url.full']).toBe('https://ledgerly.example/reports')
    expect(scrubSpan(span({ name: 'GET /accounts/50100123451234' })).name).toBe('GET /accounts/#')
  })

  it('copes with a span that has no attributes', () => {
    expect(() => scrubSpan({ name: 'x', attributes: undefined } as unknown as Parameters<typeof scrubSpan>[0])).not.toThrow()
  })
})
