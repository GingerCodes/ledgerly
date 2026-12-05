import type { Page, Request } from '@playwright/test'

/** A small, fixed set of finances for the tests, in the shape the server sends (see finance_load_snapshot). */
const account = (id: string, name: string, openingBalance: number, institution = 'HDFC') => ({
  id, name, type: id === 'CASH' ? 'cash' : 'savings', institution: id === 'CASH' ? '' : institution,
  account_number: id === 'CASH' ? '' : `00001234${id.slice(-1)}567`, status: 'active', opening_date: '2026-01-01',
  opening_balance_paise: openingBalance, created_at: '2026-01-01T00:00:00Z', updated_at: '2026-01-01T00:00:00Z',
})
const transaction = (id: number, date: string, type: string, accountId: string, description: string, amountPaise: number, categoryId: string | null) => ({
  id: `t${id}`, date, type, account_id: accountId, from_account_id: null, to_account_id: null, description, amount_paise: amountPaise,
  category_id: categoryId, notes: '', created_at: `${date}T00:00:00Z`, updated_at: `${date}T00:00:00Z`,
})

export const snapshot = {
  revision: 1,
  accounts: [account('CASH', 'Cash', 500_000), account('SB1', 'Savings', 25_000_000), account('SB2', 'Savings', 12_000_000, 'ICICI Bank')],
  categories: [
    { id: 'food', name: 'Food', parent_category_id: null, active: true },
    { id: 'groc', name: 'Groceries', parent_category_id: 'food', active: true },
    { id: 'travel', name: 'Travel & Transportation', parent_category_id: null, active: true },
    { id: 'rent', name: 'Rent', parent_category_id: null, active: true },
  ],
  transactions: [
    transaction(1, '2026-10-04', 'expense', 'CASH', 'Weekly groceries', 125_000, 'groc'),
    transaction(2, '2026-10-10', 'expense', 'CASH', 'Train tickets', 84_000, 'travel'),
    transaction(3, '2026-10-12', 'income', 'SB1', 'Salary', 9_500_000, null),
    transaction(4, '2026-10-02', 'expense', 'SB1', 'Rent', 1_800_000, 'rent'),
    transaction(5, '2026-11-03', 'expense', 'SB1', 'Rent', 1_800_000, 'rent'),
    transaction(6, '2026-11-05', 'income', 'SB1', 'Salary', 9_500_000, null),
    transaction(7, '2026-11-09', 'expense', 'CASH', 'Dinner', 164_000, 'food'),
    transaction(8, '2026-11-15', 'expense', 'CASH', 'Cab to airport', 292_000, 'travel'),
    transaction(9, '2026-11-20', 'expense', 'CASH', 'Groceries', 225_000, 'groc'),
  ],
  fixed_deposits: [
    { id: 'fd1', name: 'Emergency FD', institution: 'State Bank of India', account_number: 'FD0099887766', principal_paise: 4_000_000, start_date: '2025-12-20', maturity_date: '2026-12-20', annual_rate_basis_points: 710, interest_type: 'compound', compounds_per_year: 4, linked_account_id: 'SB1', funding_account_id: 'SB1', maturity_instruction: '', status: 'active', closed_date: null, principal_returned: 0, notes: '', created_at: '2025-12-20T00:00:00Z', updated_at: '2025-12-20T00:00:00Z' },
  ],
  balance_snapshots: [],
  transaction_changes: [],
}

/** The "today" the tests run on (10:00 in India), so greetings, "this month" and the like never change, wherever and whenever the tests run. */
export const TODAY = new Date('2026-11-29T10:00:00+05:30')

const AUTH_KEY = 'sb-e2e-auth-token' // Supabase names it after the first part of the project address (e2e.supabase.co)
// The sign-in must stay valid on the page's fixed clock (TODAY), not the real one, or the app finds it expired and signs out.
const session = () => ({
  access_token: 'a.b.c', refresh_token: 'r', token_type: 'bearer', expires_in: 3600, expires_at: Math.floor(TODAY.getTime() / 1000) + 365 * 24 * 3600,
  user: { id: '00000000-0000-0000-0000-000000000001', aud: 'authenticated', role: 'authenticated', email: 'a@example.com', app_metadata: {}, user_metadata: { full_name: 'Alex Jose' }, created_at: '2026-12-01T00:00:00Z' },
})

export interface Options {
  signedIn?: boolean
  palette?: 'classic' | 'aurora'
}

/** Answers every call the app makes to Supabase, fixes the clock, and records what the app saves. */
export async function setUp(page: Page, { signedIn = true, palette = 'classic' }: Options = {}) {
  const saved: Array<Record<string, unknown>> = []
  await page.clock.install({ time: TODAY })
  await page.addInitScript(([key, value, pal]) => {
    if (value) localStorage.setItem(key, value)
    localStorage.setItem('ledgerly-palette', pal)
  }, [AUTH_KEY, signedIn ? JSON.stringify(session()) : '', palette] as const)
  await page.route('**/rest/v1/rpc/finance_load_snapshot', (route) => route.fulfill({ json: snapshot }))
  await page.route('**/rest/v1/rpc/finance_apply_changes', async (route) => {
    saved.push((route.request() as Request).postDataJSON() as Record<string, unknown>)
    await route.fulfill({ json: saved.length + 1 })
  })
  await page.route('**/auth/v1/**', (route) => route.fulfill({ json: {} }))
  return { saved }
}

/** No horizontal scrolling: everything fits the screen width. */
export const fitsWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth)
