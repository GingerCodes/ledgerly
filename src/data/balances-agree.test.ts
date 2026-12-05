import { createRequire } from 'node:module'
import { describe, expect, it, vi } from 'vitest'
import { monthlyNetWorth } from '../domain/networth'
import { fakeSupabase, testAccount } from '../test-support/fake-supabase'
import { FinanceDatabase } from './finance-database'

vi.mock('sql.js/dist/sql-wasm.wasm?url', () => ({
  default: createRequire(import.meta.url).resolve('sql.js/dist/sql-wasm.wasm'),
}))

const base = { name: '', institution: 'SBI', accountNumber: 'FD-1234', annualRateBasisPoints: 700, interestType: 'simple' as const, compoundsPerYear: 1, maturityInstruction: '', notes: '' }

/** The Accounts page, the balance reconciliation and net worth must tell the same story, because they share one rule. */
describe('balances across the app', () => {
  it('agree on a mix of funded, unfunded and closed deposits and transfers', async () => {
    const database = await FinanceDatabase.open(
      fakeSupabase({ accounts: [testAccount('CASH', 'Cash', 5_000), testAccount('SB1', 'Savings', 1_000_000), testAccount('SB2', 'Other', 200_000)] }),
      'balances-agree-user',
    )
    await database.saveTransaction({ date: '2026-02-01', type: 'income', accountId: 'SB1', fromAccountId: null, toAccountId: null, description: 'Salary', amountPaise: 300_000, categoryId: null, notes: '' })
    await database.saveTransaction({ date: '2026-02-03', type: 'transfer', accountId: null, fromAccountId: 'SB1', toAccountId: 'CASH', description: 'ATM', amountPaise: 20_000, categoryId: null, notes: '' })
    await database.saveTransaction({ date: '2026-02-04', type: 'expense', accountId: 'CASH', fromAccountId: null, toAccountId: null, description: 'Lunch', amountPaise: 2_000, categoryId: null, notes: '' })
    const funded = await database.saveFixedDeposit({ ...base, principalPaise: 400_000, startDate: '2026-03-01', maturityDate: '2027-03-01', linkedAccountId: null, fundingAccountId: 'SB1' })
    const backdated = await database.saveFixedDeposit({ ...base, principalPaise: 150_000, startDate: '2024-06-01', maturityDate: '2026-06-01', linkedAccountId: null, fundingAccountId: null })
    await database.saveFixedDeposit({ ...base, principalPaise: 90_000, startDate: '2026-04-01', maturityDate: '2027-04-01', linkedAccountId: null, fundingAccountId: 'SB2' })
    await database.closeFixedDeposit(funded, { date: '2026-05-01', accountId: 'SB2', interestPaise: 10_000 })
    await database.closeFixedDeposit(backdated, { date: '2026-06-01', accountId: 'SB1', interestPaise: 0, returnPrincipal: true })

    const accounts = database.getAccounts()
    const deposits = database.getFixedDeposits()
    const heldInOpenDeposits = deposits.filter((deposit) => deposit.status !== 'closed').reduce((sum, deposit) => sum + deposit.principalPaise, 0)
    const accountTotal = accounts.reduce((sum, account) => sum + account.currentBalancePaise, 0)
    const [latest] = monthlyNetWorth({ accounts, transactions: database.getAllTransactions(), deposits, endMonth: '2026-11', months: 1 })

    expect(latest.totalPaise).toBe(accountTotal + heldInOpenDeposits)
    expect(latest.cashPaise + latest.savingsPaise).toBe(accountTotal)

    // A reconciliation snapshot dated after everything shows the same balance as the account's current one.
    for (const account of accounts.filter((item) => item.id !== 'CASH')) {
      await database.saveBalanceSnapshot({ accountId: account.id, date: '2026-12-31', reportedBalancePaise: 0, source: 'Statement', notes: '' })
    }
    for (const snapshot of database.getBalanceSnapshots()) {
      expect(snapshot.calculatedBalancePaise).toBe(accounts.find((account) => account.id === snapshot.accountId)!.currentBalancePaise)
    }
    await database.close()
  })
})
