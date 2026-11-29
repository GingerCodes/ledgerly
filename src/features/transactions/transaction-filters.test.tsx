// @vitest-environment jsdom
import { createRequire } from 'node:module'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FinanceProvider } from '../../app/FinanceProvider'
import { FinanceDatabase } from '../../data/finance-database'
import { fakeSupabase } from '../../test-support/fake-supabase'
import { TransactionsPage } from './TransactionsPage'

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}))

beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'] }); vi.setSystemTime(new Date(2026, 10, 15)) })
afterEach(() => { cleanup(); vi.useRealTimers() })

const row = (id: string, date: string, type: string, description: string) => ({
  id, date, type, account_id: type === 'transfer' ? null : 'CASH', from_account_id: type === 'transfer' ? 'CASH' : null, to_account_id: type === 'transfer' ? 'SB1' : null,
  description, amount_paise: 1000, category_id: null, notes: '', created_at: `${date}T00:00:00Z`, updated_at: `${date}T00:00:00Z`,
})

async function setup(mode: 'calendar' | 'financial', transactions: ReturnType<typeof row>[]) {
  const database = await FinanceDatabase.open(fakeSupabase({ transactions }), `filters-${mode}-${transactions.length}`)
  render(<MemoryRouter><FinanceProvider database={database}><TransactionsPage mode={mode} onOpenForm={() => undefined} /></FinanceProvider></MemoryRouter>)
  return database
}

describe('transaction filters', () => {
  it('narrows the list by period and by type, and a second filter keeps the first', async () => {
    const database = await setup('calendar', [
      row('a', '2026-03-05', 'expense', 'March groceries'), row('b', '2026-04-02', 'expense', 'April rent'),
      row('c', '2026-04-10', 'income', 'April salary'), row('d', '2026-04-11', 'transfer', 'April ATM'),
    ])
    await waitFor(() => expect(screen.getByText('March groceries')).toBeTruthy())
    expect(screen.getByRole('button', { name: /Period/ }).textContent).toContain('This year')

    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }))
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-04-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-04-30' } })
    await waitFor(() => expect(screen.queryByText('March groceries')).toBeNull())
    expect(screen.getByText('April rent')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'Income' }))
    await waitFor(() => expect(screen.queryByText('April rent')).toBeNull())
    expect(screen.getByText('April salary')).toBeTruthy()
    expect(screen.queryByText('April ATM')).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: 'Transfers' }))
    await waitFor(() => expect(screen.getByText('April ATM')).toBeTruthy())

    fireEvent.click(screen.getByRole('radio', { name: 'All' }))
    fireEvent.click(screen.getByRole('radio', { name: 'This year' }))
    await waitFor(() => expect(screen.getByText('March groceries')).toBeTruthy())
    expect(screen.getByRole('button', { name: /Export This year$/ })).toBeTruthy()
    await database.close()
  })

  it('offers the quick periods, with the whole year rather than year to date', async () => {
    const database = await setup('financial', [row('a', '2026-05-05', 'expense', 'Lunch')])
    await waitFor(() => expect(screen.getByText('Lunch')).toBeTruthy())
    expect(screen.getByRole('button', { name: /Period/ }).textContent).toContain('This FY')
    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    const chips = screen.getAllByRole('radio').map((chip) => chip.textContent)
    expect(chips).toEqual(expect.arrayContaining(['This week', 'Last week', 'This month', 'Last month', 'Last 3 months', 'This FY', 'Last FY', 'Custom']))
    expect(chips).not.toContain('Year to date')
    await database.close()
  })

  it('says so when nothing matches, and when the dates are the wrong way round', async () => {
    const database = await setup('financial', [row('a', '2026-05-05', 'expense', 'Lunch')])
    await waitFor(() => expect(screen.getByText('Lunch')).toBeTruthy())
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }))
    await waitFor(() => expect(screen.getByText('No transactions match these filters.')).toBeTruthy())
    fireEvent.click(screen.getByRole('radio', { name: 'All' }))
    fireEvent.click(screen.getByRole('button', { name: /Period/ }))
    fireEvent.click(screen.getByRole('radio', { name: 'Custom' }))
    fireEvent.change(screen.getByLabelText('From'), { target: { value: '2026-09-01' } })
    fireEvent.change(screen.getByLabelText('To'), { target: { value: '2026-08-01' } })
    await waitFor(() => expect(screen.getByText(/start date must be on or before/)).toBeTruthy())
    await database.close()
  })
})
