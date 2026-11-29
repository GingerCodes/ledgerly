// @vitest-environment jsdom
import { createRequire } from 'node:module'
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { MemoryRouter } from 'react-router'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { FinanceProvider } from '../../app/FinanceProvider'
import { FinanceDatabase } from '../../data/finance-database'
import { makePeriod } from '../../lib/period'
import { fakeSupabase } from '../../test-support/fake-supabase'
import { TransactionsPage } from './TransactionsPage'

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}))

afterEach(cleanup)

const row = (id: string, date: string, type: string, description: string) => ({
  id, date, type, account_id: type === 'transfer' ? null : 'CASH', from_account_id: type === 'transfer' ? 'CASH' : null, to_account_id: type === 'transfer' ? 'SB1' : null,
  description, amount_paise: 1000, category_id: null, notes: '', created_at: `${date}T00:00:00Z`, updated_at: `${date}T00:00:00Z`,
})

describe('transaction filters', () => {
  it('narrows the list by month and by type, and a second filter keeps the first', async () => {
    const database = await FinanceDatabase.open(fakeSupabase({
      transactions: [
        row('a', '2026-03-05', 'expense', 'March groceries'), row('b', '2026-04-02', 'expense', 'April rent'),
        row('c', '2026-04-10', 'income', 'April salary'), row('d', '2026-04-11', 'transfer', 'April ATM'),
      ],
    }), 'filters-user')
    render(
      <MemoryRouter>
        <FinanceProvider database={database}>
          <TransactionsPage period={makePeriod('calendar', 2026)} onYearChange={() => undefined} onOpenForm={() => undefined} />
        </FinanceProvider>
      </MemoryRouter>,
    )
    await waitFor(() => expect(screen.getByText('March groceries')).toBeTruthy())

    fireEvent.change(screen.getByRole('combobox', { name: 'Month' }), { target: { value: '2026-04' } })
    await waitFor(() => expect(screen.queryByText('March groceries')).toBeNull())
    expect(screen.getByText('April rent')).toBeTruthy()

    fireEvent.click(screen.getByRole('radio', { name: 'Income' }))
    await waitFor(() => expect(screen.queryByText('April rent')).toBeNull())
    expect(screen.getByText('April salary')).toBeTruthy()
    expect(screen.queryByText('April ATM')).toBeNull()

    fireEvent.click(screen.getByRole('radio', { name: 'Transfers' }))
    await waitFor(() => expect(screen.getByText('April ATM')).toBeTruthy())

    fireEvent.change(screen.getByRole('combobox', { name: 'Month' }), { target: { value: '' } })
    fireEvent.click(screen.getByRole('radio', { name: 'All' }))
    await waitFor(() => expect(screen.getByText('March groceries')).toBeTruthy())
    expect(screen.getByRole('button', { name: /Export 2026$/ })).toBeTruthy()
    await database.close()
  })

  it('offers the months of the chosen period, and says so when nothing matches', async () => {
    const database = await FinanceDatabase.open(fakeSupabase({ transactions: [row('a', '2026-05-05', 'expense', 'Lunch')] }), 'filters-user-2')
    render(
      <MemoryRouter>
        <FinanceProvider database={database}>
          <TransactionsPage period={makePeriod('financial', 2026)} onYearChange={() => undefined} onOpenForm={() => undefined} />
        </FinanceProvider>
      </MemoryRouter>,
    )
    const options = Array.from((screen.getByRole('combobox', { name: 'Month' }) as HTMLSelectElement).options).map((option) => option.textContent)
    expect(options[0]).toBe('All months')
    expect(options[1]).toBe('April 2026')
    expect(options.at(-1)).toBe('March 2027')
    fireEvent.click(screen.getByRole('radio', { name: 'Income' }))
    await waitFor(() => expect(screen.getByText('No transactions match these filters.')).toBeTruthy())
    await database.close()
  })
})
