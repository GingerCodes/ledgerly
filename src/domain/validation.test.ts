import { describe, expect, it } from 'vitest'
import type { FixedDepositInput, TransactionInput } from './models'
import {
  normalizeBalanceSnapshotInput,
  normalizeCategoryName,
  normalizeFixedDepositInput,
  normalizeSavingsAccountInput,
  validateFixedDepositClose,
  validateTransactionInput,
} from './validation'

const expense: TransactionInput = { date: '2026-11-01', type: 'expense', accountId: 'CASH', fromAccountId: null, toAccountId: null, description: 'Lunch', amountPaise: 100, categoryId: null, notes: '' }
const transfer: TransactionInput = { ...expense, type: 'transfer', accountId: null, fromAccountId: 'CASH', toAccountId: 'SB1' }
const deposit: FixedDepositInput = {
  name: '', institution: ' SBI ', accountNumber: ' FD1 ', principalPaise: 100000, startDate: '2026-01-01', maturityDate: '2027-01-01', annualRateBasisPoints: 700,
  interestType: 'simple', compoundsPerYear: 1, linkedAccountId: null, fundingAccountId: null, maturityInstruction: ' renew ', notes: ' n ',
}

describe('transaction validation', () => {
  it('accepts a good expense and transfer', () => {
    expect(() => validateTransactionInput(expense)).not.toThrow()
    expect(() => validateTransactionInput(transfer)).not.toThrow()
  })

  it.each([
    ['a bad date', { ...expense, date: '2026-13-01' }, 'valid transaction date'],
    ['a zero amount', { ...expense, amountPaise: 0 }, 'greater than zero'],
    ['a fractional amount', { ...expense, amountPaise: 1.5 }, 'greater than zero'],
    ['a blank description', { ...expense, description: '   ' }, 'Description cannot be empty'],
    ['no account on an expense', { ...expense, accountId: null }, 'Choose an account'],
    ['a transfer to the same account', { ...transfer, toAccountId: 'CASH' }, 'two different accounts'],
    ['a transfer with a category', { ...transfer, categoryId: 'food' }, 'cannot have an expense category'],
  ])('rejects %s', (_label, input, message) => {
    expect(() => validateTransactionInput(input as TransactionInput)).toThrow(message)
  })
})

describe('other input rules', () => {
  it('trims savings account fields and rejects blanks and negative balances', () => {
    expect(normalizeSavingsAccountInput({ name: ' Main ', institution: ' HDFC ', accountNumber: ' 123 ', openingDate: '2026-01-01', openingBalancePaise: 0 })).toEqual({ name: 'Main', institution: 'HDFC', accountNumber: '123' })
    expect(() => normalizeSavingsAccountInput({ name: '', institution: 'HDFC', accountNumber: '1', openingDate: '2026-01-01', openingBalancePaise: 0 })).toThrow('required')
    expect(() => normalizeSavingsAccountInput({ name: 'a', institution: 'b', accountNumber: '1', openingDate: '2026-01-01', openingBalancePaise: -1 })).toThrow('cannot be negative')
  })

  it('trims a category name and rejects an empty one', () => {
    expect(normalizeCategoryName('  Food ')).toBe('Food')
    expect(() => normalizeCategoryName('  ')).toThrow('cannot be empty')
  })

  it('trims deposit fields and enforces dates, principal, rate and compounding limits', () => {
    expect(normalizeFixedDepositInput(deposit)).toEqual({ name: '', institution: 'SBI', accountNumber: 'FD1', maturityInstruction: 'renew', notes: 'n' })
    expect(normalizeFixedDepositInput({ ...deposit, name: '  Emergency FD ' }).name).toBe('Emergency FD')
    expect(() => normalizeFixedDepositInput({ ...deposit, maturityDate: '2025-12-31' })).toThrow('maturity cannot be before')
    expect(() => normalizeFixedDepositInput({ ...deposit, principalPaise: 0 })).toThrow('principal')
    expect(() => normalizeFixedDepositInput({ ...deposit, annualRateBasisPoints: -1 })).toThrow('interest rate')
    expect(() => normalizeFixedDepositInput({ ...deposit, compoundsPerYear: 366 })).toThrow('1 to 365')
  })

  it('checks the closing date and interest', () => {
    expect(() => validateFixedDepositClose({ date: '2026-11-01', interestPaise: 0 })).not.toThrow()
    expect(() => validateFixedDepositClose({ date: 'x', interestPaise: 0 })).toThrow('closing date')
    expect(() => validateFixedDepositClose({ date: '2026-11-01', interestPaise: -1 })).toThrow('Interest cannot be negative')
  })

  it('needs a source and a non-negative reported balance for a snapshot', () => {
    const base = { accountId: 'SB1', date: '2026-11-01', reportedBalancePaise: 0, source: ' Statement ', notes: ' ok ' }
    expect(normalizeBalanceSnapshotInput(base)).toEqual({ source: 'Statement', notes: 'ok' })
    expect(() => normalizeBalanceSnapshotInput({ ...base, source: ' ' })).toThrow('where this balance came from')
    expect(() => normalizeBalanceSnapshotInput({ ...base, reportedBalancePaise: -1 })).toThrow('cannot be negative')
  })
})
