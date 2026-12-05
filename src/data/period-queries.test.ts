import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import { fakeSupabase } from '../test-support/fake-supabase'
import { FinanceDatabase } from './finance-database'

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}))

const tx = (id: string, date: string, type: 'expense' | 'income', amount: number) => ({
  id, date, type, account_id: type === 'expense' ? 'CASH' : 'SB1', from_account_id: null, to_account_id: null,
  description: `tx ${id}`, amount_paise: amount, category_id: null, notes: '', created_at: `${date}T00:00:00Z`, updated_at: `${date}T00:00:00Z`,
})

describe('period queries', () => {
  it('includes both boundary dates of a financial year and nothing outside it', async () => {
    const database = await FinanceDatabase.open(fakeSupabase({
      transactions: [
        tx('before', '2026-03-31', 'expense', 100),
        tx('first', '2026-04-01', 'expense', 200),
        tx('income', '2026-12-25', 'income', 5000),
        tx('last', '2027-03-31', 'expense', 400),
        tx('after', '2027-04-01', 'expense', 800),
      ],
    }), 'period-user')

    expect(database.getTransactions('2026-04-01', '2027-03-31').map((item) => item.id).sort()).toEqual(['first', 'income', 'last'])
    expect(database.getPeriodSummary('2026-04-01', '2027-03-31')).toMatchObject({ expensePaise: 600, incomePaise: 5000, transactionCount: 3 })
    expect(database.getTransactions('2026-04-01', '2027-03-31', 'tx last').map((item) => item.id)).toEqual(['last'])
    expect(database.getRecentTransactions(2).map((item) => item.id)).toEqual(['after', 'last'])
    await database.close()
  })

  it('can limit the expense report to one account', async () => {
    const withAccount = (id: string, accountId: string, amount: number) => ({ ...tx(id, '2026-05-01', 'expense', amount), account_id: accountId })
    const database = await FinanceDatabase.open(fakeSupabase({
      transactions: [withAccount('cash', 'CASH', 100), withAccount('bank', 'SB1', 700), { ...tx('salary', '2026-05-02', 'income', 9000), account_id: 'SB1' }],
    }), 'report-account-user')
    const ids = (accountId: string | null) => database.getExpenseReportTransactions('2026-04-01', '2027-03-31', null, accountId).map((item) => item.id).sort()
    expect(ids(null)).toEqual(['bank', 'cash'])
    expect(ids('SB1')).toEqual(['bank'])
    expect(ids('CASH')).toEqual(['cash'])
    await database.close()
  })

  it('filters transactions by type, and the report can cover income instead of expenses', async () => {
    const transfer = { ...tx('move', '2026-05-03', 'expense', 300), type: 'transfer', account_id: null, from_account_id: 'SB1', to_account_id: 'CASH' }
    const database = await FinanceDatabase.open(fakeSupabase({
      transactions: [tx('spend', '2026-05-01', 'expense', 100), { ...tx('pay', '2026-05-02', 'income', 9000), account_id: 'SB1' }, transfer],
    }), 'type-filter-user')
    const ids = (type: 'expense' | 'income' | 'transfer' | null) => database.getTransactions('2026-04-01', '2027-03-31', '', type).map((item) => item.id)
    expect(ids(null).sort()).toEqual(['move', 'pay', 'spend'])
    expect(ids('income')).toEqual(['pay'])
    expect(ids('transfer')).toEqual(['move'])
    expect(database.getTransactions('2026-04-01', '2027-03-31', 'tx spend', 'income')).toEqual([])
    expect(database.getExpenseReportTransactions('2026-04-01', '2027-03-31', null, null, 'income').map((item) => item.id)).toEqual(['pay'])
    expect(database.getExpenseReportTransactions('2026-04-01', '2027-03-31', null, 'SB1', 'income').map((item) => item.id)).toEqual(['pay'])
    expect(database.getExpenseReportTransactions('2026-04-01', '2027-03-31', null).map((item) => item.id)).toEqual(['spend'])
    expect(() => database.getExpenseReportTransactions('2026-04-01', '2027-03-31', null, null, 'transfer' as never)).toThrow()
    await database.close()
  })

  it('filters by every account involved, together with the other filters', async () => {
    const transfer = (id: string, from: string, to: string) => ({
      ...tx(id, '2026-05-03', 'expense', 300), type: 'transfer', account_id: null, from_account_id: from, to_account_id: to,
    })
    const database = await FinanceDatabase.open(fakeSupabase({
      transactions: [
        tx('spend', '2026-05-01', 'expense', 100),
        tx('pay', '2026-05-02', 'income', 9000),
        transfer('out', 'SB1', 'CASH'),
        transfer('in', 'CASH', 'SB1'),
        tx('outside', '2027-05-01', 'income', 100),
      ],
    }), 'account-filter-user')
    const ids = (accountId: string | null, type: 'expense' | 'income' | 'transfer' | null = null, search = '') =>
      database.getTransactions('2026-04-01', '2027-03-31', search, type, accountId).map((item) => item.id).sort()
    expect(ids('SB1')).toEqual(['in', 'out', 'pay'])
    expect(ids('CASH')).toEqual(['in', 'out', 'spend'])
    expect(ids('SB1', 'transfer')).toEqual(['in', 'out'])
    expect(ids('SB1', 'transfer', 'tx out')).toEqual(['out'])
    expect(ids('unknown')).toEqual([])
    expect(ids(null)).toEqual(['in', 'out', 'pay', 'spend'])
    await database.close()
  })
})

describe('suggestion transactions', () => {
  it('include the latest of each type even when overall history is dominated by one type', async () => {
    const many = Array.from({ length: 520 }, (_, index) => tx(`e${index}`, '2026-06-01', 'expense', 100))
    const database = await FinanceDatabase.open(fakeSupabase({ transactions: [{ ...tx('old-income', '2026-04-02', 'income', 5000), account_id: 'SB1' }, ...many] }), 'suggestion-user')
    const ids = database.getSuggestionTransactions().map((item) => item.id)
    expect(ids).toContain('old-income')
    expect(new Set(ids).size).toBe(ids.length)
    expect(database.getRecentTransactions(500).map((item) => item.id)).not.toContain('old-income')
    await database.close()
  })
})
