import { describe, expect, it } from 'vitest'
import { accountBalances, type Movement } from './balances'
import type { FixedDeposit } from './models'

const accounts = [{ id: 'CASH', openingBalancePaise: 10_000 }, { id: 'SB1', openingBalancePaise: 50_000 }, { id: 'SB2', openingBalancePaise: 0 }]
const move = (date: string, type: Movement['type'], amountPaise: number, ids: Partial<Movement>): Movement => ({ date, type, accountId: null, fromAccountId: null, toAccountId: null, amountPaise, ...ids })
const deposit = (overrides: Partial<FixedDeposit>): FixedDeposit => ({
  id: 'fd', name: '', institution: 'SBI', accountNumber: 'FD', principalPaise: 20_000, startDate: '2026-04-10', maturityDate: '2027-04-10', annualRateBasisPoints: 700,
  interestType: 'simple', compoundsPerYear: 1, linkedAccountId: null, fundingAccountId: null, maturityInstruction: '', status: 'active', closedDate: null, principalReturned: false, notes: '', createdAt: '', updatedAt: '', ...overrides,
})
const at = (balances: Map<string, number>, id: string) => balances.get(id)

describe('accountBalances', () => {
  it('applies income, expenses and transfers without treating transfers as spending', () => {
    const balances = accountBalances(accounts, [
      move('2026-01-01', 'expense', 2_000, { accountId: 'CASH' }),
      move('2026-01-02', 'transfer', 5_000, { fromAccountId: 'SB1', toAccountId: 'CASH' }),
      move('2026-01-03', 'income', 1_000, { accountId: 'SB1' }),
    ], [])
    expect(balances).toEqual(new Map([['CASH', 13_000], ['SB1', 46_000], ['SB2', 0]]))
  })

  it('counts only what happened on or before asOf, including that day, and everything when it is left out', () => {
    const movements = [move('2026-02-10', 'income', 1_000, { accountId: 'SB1' }), move('2026-02-11', 'income', 4_000, { accountId: 'SB1' })]
    expect(at(accountBalances(accounts, movements, [], '2026-02-10'), 'SB1')).toBe(51_000)
    expect(at(accountBalances(accounts, movements, [], '2026-02-09'), 'SB1')).toBe(50_000)
    expect(at(accountBalances(accounts, movements, []), 'SB1')).toBe(55_000)
  })

  it('takes a funded deposit out of its account from the start date', () => {
    const funded = [deposit({ fundingAccountId: 'SB1' })]
    expect(at(accountBalances(accounts, [], funded, '2026-04-09'), 'SB1')).toBe(50_000)
    expect(at(accountBalances(accounts, [], funded, '2026-04-10'), 'SB1')).toBe(30_000)
    expect(at(accountBalances(accounts, [], funded), 'SB1')).toBe(30_000)
  })

  it('returns a closed funded deposit\'s principal to the maturity account, else the funding account, from the closing date', () => {
    const closed = deposit({ fundingAccountId: 'SB1', linkedAccountId: 'SB2', status: 'closed', closedDate: '2026-09-01' })
    expect(accountBalances(accounts, [], [closed], '2026-08-31').get('SB2')).toBe(0)
    const after = accountBalances(accounts, [], [closed], '2026-09-01')
    expect(after.get('SB1')).toBe(30_000)
    expect(after.get('SB2')).toBe(20_000)
    const noMaturityAccount = accountBalances(accounts, [], [{ ...closed, linkedAccountId: null }])
    expect(noMaturityAccount.get('SB1')).toBe(50_000)
  })

  it('only credits an unfunded deposit when the user chose to add the principal', () => {
    const base = { fundingAccountId: null, linkedAccountId: 'SB2', status: 'closed' as const, closedDate: '2026-09-01' }
    expect(at(accountBalances(accounts, [], [deposit({ ...base, principalReturned: false })]), 'SB2')).toBe(0)
    expect(at(accountBalances(accounts, [], [deposit({ ...base, principalReturned: true })]), 'SB2')).toBe(20_000)
  })

  it('dates an old closed deposit with no closing date by the day it was last updated, and ignores accounts it does not know', () => {
    const old = deposit({ fundingAccountId: 'SB1', status: 'closed', closedDate: null, updatedAt: '2026-06-15T10:00:00Z' })
    expect(at(accountBalances(accounts, [], [old], '2026-06-14'), 'SB1')).toBe(30_000)
    expect(at(accountBalances(accounts, [], [old], '2026-06-15'), 'SB1')).toBe(50_000)
    expect(accountBalances(accounts, [move('2026-01-01', 'income', 5, { accountId: 'GONE' })], []).has('GONE')).toBe(false)
  })
})
