import { describe, expect, it } from 'vitest'
import { monthlyNetWorth } from './networth'
import type { Account, FixedDeposit, Transaction } from './models'

const account = (id: string, type: Account['type'], openingBalancePaise: number, openingDate = '2026-01-01'): Account => ({
  id, name: id, type, institution: '', accountNumber: '', status: 'active', openingDate, openingBalancePaise, currentBalancePaise: 0, createdAt: '', updatedAt: '',
})
const tx = (id: string, date: string, type: Transaction['type'], accountId: string | null, amountPaise: number): Transaction => ({
  id, date, type, accountId, fromAccountId: null, toAccountId: null, description: id, amountPaise, categoryId: null, notes: '', createdAt: '', updatedAt: '',
})
const deposit = (overrides: Partial<FixedDeposit>): FixedDeposit => ({
  id: 'fd', name: '', institution: 'SBI', accountNumber: 'FD', principalPaise: 40_000, startDate: '2026-04-10', maturityDate: '2027-04-10', annualRateBasisPoints: 700,
  interestType: 'simple', compoundsPerYear: 1, linkedAccountId: null, fundingAccountId: null, maturityInstruction: '', status: 'active', closedDate: null, principalReturned: false, notes: '', createdAt: '', updatedAt: '', ...overrides,
})

const accounts = [account('CASH', 'cash', 0), account('SB1', 'savings', 100_000)]

describe('monthlyNetWorth', () => {
  it('follows balances month by month', () => {
    const points = monthlyNetWorth({
      accounts,
      transactions: [tx('salary', '2026-02-10', 'income', 'SB1', 50_000), tx('lunch', '2026-03-05', 'expense', 'CASH', 1_000)],
      deposits: [],
      endMonth: '2026-03',
      months: 3,
    })
    expect(points.map((point) => point.month)).toEqual(['2026-01', '2026-02', '2026-03'])
    expect(points.map((point) => point.totalPaise)).toEqual([100_000, 150_000, 149_000])
    expect(points[2]).toMatchObject({ cashPaise: -1_000, savingsPaise: 150_000 })
  })

  it('moving money into a funded deposit leaves net worth unchanged; an unfunded deposit adds to it', () => {
    const funded = monthlyNetWorth({ accounts, transactions: [], deposits: [deposit({ fundingAccountId: 'SB1' })], endMonth: '2026-05', months: 3 })
    expect(funded.map((point) => point.totalPaise)).toEqual([100_000, 100_000, 100_000])
    expect(funded[2]).toMatchObject({ savingsPaise: 60_000, fixedDepositsPaise: 40_000 })

    const legacy = monthlyNetWorth({ accounts, transactions: [], deposits: [deposit({})], endMonth: '2026-05', months: 3 })
    expect(legacy.map((point) => point.totalPaise)).toEqual([100_000, 140_000, 140_000])
  })

  it('counts accounts only from their opening date', () => {
    const points = monthlyNetWorth({ accounts: [...accounts, account('SB2', 'savings', 20_000, '2026-03-15')], transactions: [], deposits: [], endMonth: '2026-03', months: 3 })
    expect(points.map((point) => point.savingsPaise)).toEqual([100_000, 100_000, 120_000])
  })

  it('a closed deposit stops counting on its closing date and its principal returns to the account it was paid into', () => {
    const closed = deposit({ fundingAccountId: 'SB1', startDate: '2026-01-05', maturityDate: '2026-04-01', status: 'closed', closedDate: '2026-03-10' })
    const points = monthlyNetWorth({ accounts, transactions: [], deposits: [closed], endMonth: '2026-04', months: 4 })
    expect(points.map((point) => point.fixedDepositsPaise)).toEqual([40_000, 40_000, 0, 0])
    expect(points.map((point) => point.savingsPaise)).toEqual([60_000, 60_000, 100_000, 100_000])
    expect(points.map((point) => point.totalPaise)).toEqual([100_000, 100_000, 100_000, 100_000])

    const paidElsewhere = monthlyNetWorth({ accounts: [...accounts, account('SB2', 'savings', 0)], transactions: [], deposits: [{ ...closed, linkedAccountId: 'SB2' }], endMonth: '2026-04', months: 1 })
    expect(paidElsewhere[0]).toMatchObject({ savingsPaise: 100_000, fixedDepositsPaise: 0 }) // SB1 60,000 + SB2 40,000
  })

  it('counts income dated before the account\'s opening date (the date defaults to the day it was added)', () => {
    const points = monthlyNetWorth({
      accounts: [account('SB9', 'savings', 0, '2026-11-28')],
      transactions: [tx('salary', '2026-10-15', 'income', 'SB9', 50_000)],
      deposits: [],
      endMonth: '2026-11',
      months: 3,
    })
    expect(points.map((point) => point.totalPaise)).toEqual([0, 50_000, 50_000])
  })

  it('keeps net worth steady when a deposit with no source closes and its principal is added to the account', () => {
    const base = deposit({ fundingAccountId: null, startDate: '2026-02-10', principalPaise: 40_000 })
    const run = (closed: Partial<FixedDeposit>) => monthlyNetWorth({
      accounts, transactions: [], deposits: [{ ...base, ...closed }], endMonth: '2026-06', months: 5,
    }).map((point) => point.totalPaise)
    // February to June: the deposit's principal is added from its start (nothing was taken from the account)
    expect(run({})).toEqual([140_000, 140_000, 140_000, 140_000, 140_000])
    // closing in May with the principal added: it moves from the deposit into the account, so the total does not change
    expect(run({ status: 'closed', closedDate: '2026-05-15', linkedAccountId: 'SB1', principalReturned: true })).toEqual([140_000, 140_000, 140_000, 140_000, 140_000])
    // closing without adding it: the principal leaves net worth in May
    expect(run({ status: 'closed', closedDate: '2026-05-15', linkedAccountId: 'SB1', principalReturned: false })).toEqual([140_000, 140_000, 140_000, 100_000, 100_000])
  })
})
