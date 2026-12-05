// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { formatRupees, type Account, type FixedDeposit, type Transaction } from '../../domain/models'

let accounts: Account[] = []
let deposits: FixedDeposit[] = []
let transactions: Transaction[] = []
vi.mock('../../app/finance-context', () => ({
  useFinance: () => ({ accounts, deposits, allTransactions: () => transactions }),
  useFinanceQuery: () => [],
}))

import { SummaryCards } from './SummaryCards'
import { UpcomingPanel } from './UpcomingPanel'

afterEach(cleanup)

const account = (id: string, balance: number, type: Account['type'] = 'savings', status: Account['status'] = 'active'): Account => ({
  id, name: `Acct ${id}`, type, institution: '', accountNumber: '', status, openingDate: '2026-01-01', openingBalancePaise: balance, currentBalancePaise: balance, createdAt: '', updatedAt: '',
})
const empty = { incomePaise: 0, expensePaise: 0, expensesByCategory: [] } as never

describe('SummaryCards', () => {
  it('titles the cards without repeating the month', () => {
    accounts = []
    deposits = []
    transactions = []
    render(<SummaryCards month="2026-11" summary={empty} previous={empty} />)
    for (const title of ['Net worth', 'Income', 'Expenses', 'Cash', 'SB savings', 'FD principal']) expect(screen.getByText(title)).toBeTruthy()
    expect(screen.getByText('Income').closest('article')?.querySelector('.lucide-arrow-down-left')).toBeTruthy()
    expect(screen.getByText('Expenses').closest('article')?.querySelector('.lucide-arrow-up-right')).toBeTruthy()
    expect(screen.getByText('Net worth').closest('article')?.querySelectorAll('dd')).toHaveLength(3)
    expect(screen.getByText('Net worth').closest('article')?.querySelector('.sparkline')).toBeNull()
    expect(document.body.textContent).not.toMatch(/·\s*November/)
  })

  it('shows a selected-month breakdown that adds up to net worth', () => {
    accounts = [account('cash', -500, 'cash'), account('sb1', 10000), account('sb2', 2000, 'savings', 'inactive')]
    const deposit = (status: FixedDeposit['status'], principalPaise: number, startDate: string): FixedDeposit => ({
      id: status, name: '', institution: 'Bank', accountNumber: '', principalPaise, startDate, maturityDate: '2031-01-01',
      annualRateBasisPoints: 0, interestType: 'simple', compoundsPerYear: 1, linkedAccountId: null,
      fundingAccountId: null, maturityInstruction: '', status, closedDate: null, principalReturned: false, notes: '', createdAt: '', updatedAt: '',
    })
    deposits = [deposit('active', 30000, '2026-02-01'), deposit('matured', 4000, '2025-01-01'), { ...deposit('closed', 9000, '2025-01-01'), closedDate: '2025-12-01' }]
    transactions = [{
      id: 'income', date: '2026-02-10', type: 'income', accountId: 'sb1', fromAccountId: null, toAccountId: null,
      description: 'Income', amountPaise: 5000, categoryId: null, notes: '', createdAt: '', updatedAt: '',
    }]
    const { rerender } = render(<SummaryCards month="2026-01" summary={empty} previous={empty} />)
    const row = (name: string) => screen.getByText(name).closest('div')!
    const netWorth = () => screen.getByText('Net worth').closest('article')!
    expect(screen.getByText('January 2026 end balances')).toBeTruthy()
    expect(within(row('Cash')).getByText(formatRupees(-500))).toBeTruthy()
    expect(within(row('SB savings')).getByText(formatRupees(12000))).toBeTruthy()
    expect(within(row('FD principal')).getByText(formatRupees(4000))).toBeTruthy()
    expect(within(netWorth()).getByLabelText(formatRupees(15500))).toBeTruthy()
    rerender(<SummaryCards month="2026-02" summary={empty} previous={empty} />)
    expect(screen.getByText('February 2026 end balances')).toBeTruthy()
    expect(within(row('Cash')).getByText(formatRupees(-500))).toBeTruthy()
    expect(within(row('SB savings')).getByText(formatRupees(17000))).toBeTruthy()
    expect(within(row('FD principal')).getByText(formatRupees(34000))).toBeTruthy()
    expect(within(netWorth()).getByLabelText(formatRupees(50500))).toBeTruthy()
  })
})

describe('UpcomingPanel', () => {
  it('lists active savings accounts by balance, five at most, with a +N more link', () => {
    deposits = []
    transactions = []
    accounts = [1, 2, 3, 4, 5, 6, 7].map((n) => account(String(n), n * 1000)).concat(account('c', 99999, 'cash'), account('x', 88888, 'savings', 'inactive'))
    render(<UpcomingPanel onNavigate={() => undefined} />)
    const names = screen.getAllByText(/^Acct \d$/).map((node) => node.textContent)
    expect(names).toEqual(['Acct 7', 'Acct 6', 'Acct 5', 'Acct 4', 'Acct 3'])
    expect(screen.getByRole('button', { name: '+2 more' })).toBeTruthy()
  })

  it('shows one plain line, not the empty block, when nothing matures', () => {
    accounts = [account('1', 5000)]
    render(<UpcomingPanel onNavigate={() => undefined} />)
    expect(screen.getByText('No deposits maturing in the next 90 days.').className).toBe('upcoming-none')
  })
})
