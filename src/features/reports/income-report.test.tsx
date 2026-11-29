// @vitest-environment jsdom
import { createRequire } from 'node:module'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FinanceProvider } from '../../app/FinanceProvider'
import { FinanceDatabase } from '../../data/finance-database'
import { fakeSupabase } from '../../test-support/fake-supabase'
import { ReportsPage } from './ReportsPage'
import { useExpenseReport } from './useExpenseReport'

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}))

// The report starts at the beginning of the current year, so the clock is fixed to keep the rows below inside it.
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 15)) })
afterEach(() => { cleanup(); vi.useRealTimers() })

const row = (id: string, type: string, description: string, amount: number) => ({
  id, date: '2026-11-10', type, account_id: 'CASH', from_account_id: null, to_account_id: null,
  description, amount_paise: amount, category_id: null, notes: '', created_at: '2026-11-10T00:00:00Z', updated_at: '2026-11-10T00:00:00Z',
})

function FinancialHarness() {
  return <ReportsPage report={useExpenseReport('financial')} mode="financial" onEditTransaction={() => undefined} />
}

function Harness() {
  return <ReportsPage report={useExpenseReport('calendar')} mode="calendar" onEditTransaction={() => undefined} />
}

describe('income report', () => {
  it('reports expenses by default and income when asked, with matching wording', async () => {
    const database = await FinanceDatabase.open(fakeSupabase({ transactions: [row('e', 'expense', 'Lunch', 25000), row('i', 'income', 'Salary', 900000)] }), 'income-report-user')
    render(<MemoryRouter><FinanceProvider database={database}><Harness /></FinanceProvider></MemoryRouter>)

    fireEvent.click(screen.getByRole('button', { name: /Generate report/ }))
    await waitFor(() => expect(screen.getByText('Total expenses')).toBeTruthy())
    expect(screen.getAllByText('₹250.00').length).toBeGreaterThan(0)
    expect(screen.getByText('Lunch')).toBeTruthy()

    expect(screen.getByRole('radio', { name: 'Expenses' }).getAttribute('aria-checked')).toBe('true')
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }))
    fireEvent.click(screen.getByRole('button', { name: /Generate report/ }))
    await waitFor(() => expect(screen.getByText('Total income')).toBeTruthy())
    expect(screen.getAllByText('₹9,000.00').length).toBeGreaterThan(0)
    expect(screen.queryByText('₹250.00')).toBeNull()
    expect(screen.getByText('Salary')).toBeTruthy()
    expect(screen.queryByText('Lunch')).toBeNull()
    expect(screen.getByText('Where it came from')).toBeTruthy()
    expect(screen.getByRole('heading', { name: 'Income transactions' })).toBeTruthy()
    await database.close()
  })

  it('switching Expenses/Income re-runs a generated report, so results never contradict the switch', async () => {
    const database = await FinanceDatabase.open(fakeSupabase({ transactions: [row('e', 'expense', 'Lunch', 25000), row('i', 'income', 'Salary', 900000)] }), 'income-report-user-2')
    render(<MemoryRouter><FinanceProvider database={database}><Harness /></FinanceProvider></MemoryRouter>)
    fireEvent.click(screen.getByRole('button', { name: /Generate report/ }))
    await waitFor(() => expect(screen.getByText('Total expenses')).toBeTruthy())
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }))
    await waitFor(() => expect(screen.getByText('Total income')).toBeTruthy())
    expect(screen.getByText('Salary')).toBeTruthy()
    await database.close()
  })

  it('after the financial year turns over with the app open, the period restarts on the new year and is not start-after-end', async () => {
    const database = await FinanceDatabase.open(fakeSupabase({}), 'income-report-user-3')
    vi.setSystemTime(new Date(2027, 2, 31))
    const tree = () => <MemoryRouter><FinanceProvider database={database}><FinancialHarness /></FinanceProvider></MemoryRouter>
    const { rerender } = render(tree())
    expect(screen.getByRole('button', { name: /Period/ }).textContent).toContain('1 Apr 2026 – 31 Mar 2027')
    vi.setSystemTime(new Date(2027, 3, 1))
    rerender(tree())
    await waitFor(() => expect(screen.getByRole('button', { name: /Period/ }).textContent).toContain('1 Apr 2027 – 1 Apr 2027'))
    await database.close()
  })
})
