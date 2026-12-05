import {
  isIsoDate,
  type BalanceSnapshotInput,
  type FixedDepositInput,
  type TransactionInput,
} from './models'

/** Input checks for everything that can be saved. They throw an Error with a message meant to be shown to the user. */

export function validateTransactionInput(input: TransactionInput): void {
  if (!isIsoDate(input.date)) throw new Error('Enter a valid transaction date.')
  if (!Number.isSafeInteger(input.amountPaise) || input.amountPaise <= 0) {
    throw new Error('Amount must be greater than zero.')
  }
  if (!input.description.trim()) throw new Error('Description cannot be empty.')

  if (input.type === 'transfer') {
    if (!input.fromAccountId || !input.toAccountId || input.fromAccountId === input.toAccountId) {
      throw new Error('Choose two different accounts for a transfer.')
    }
    if (input.accountId !== null || input.categoryId !== null) {
      throw new Error('Transfers cannot have an expense category or single account.')
    }
  } else {
    if (!input.accountId || input.fromAccountId || input.toAccountId) {
      throw new Error('Choose an account for income or expense transactions.')
    }
  }
}

export interface SavingsAccountInput {
  id?: string
  name: string
  institution: string
  accountNumber: string
  openingDate: string
  openingBalancePaise: number
}

/** Validates a savings account and returns it with the text fields trimmed. */
export function normalizeSavingsAccountInput(input: SavingsAccountInput) {
  const name = input.name.trim()
  const institution = input.institution.trim()
  const accountNumber = input.accountNumber.trim()
  if (!name || !institution || !accountNumber) {
    throw new Error('Account name, institution, and account number are required.')
  }
  if (!isIsoDate(input.openingDate)) throw new Error('Enter a valid opening date.')
  if (!Number.isSafeInteger(input.openingBalancePaise) || input.openingBalancePaise < 0) {
    throw new Error('Opening balance cannot be negative.')
  }
  return { name, institution, accountNumber }
}

export function normalizeCategoryName(name: string): string {
  const trimmed = name.trim()
  if (!trimmed) throw new Error('Category name cannot be empty.')
  return trimmed
}

/** Validates a fixed deposit and returns it with the text fields trimmed. */
export function normalizeFixedDepositInput(input: FixedDepositInput) {
  const name = input.name.trim()
  const institution = input.institution.trim()
  const accountNumber = input.accountNumber.trim()
  if (!institution || !accountNumber) {
    throw new Error('Institution and FD account/reference number are required.')
  }
  if (!isIsoDate(input.startDate) || !isIsoDate(input.maturityDate) || input.maturityDate < input.startDate) {
    throw new Error('Enter valid FD dates; maturity cannot be before the start date.')
  }
  if (!Number.isSafeInteger(input.principalPaise) || input.principalPaise <= 0) {
    throw new Error('FD principal must be greater than zero.')
  }
  if (!Number.isSafeInteger(input.annualRateBasisPoints) || input.annualRateBasisPoints < 0) {
    throw new Error('Enter a valid annual interest rate.')
  }
  if (!Number.isSafeInteger(input.compoundsPerYear) || input.compoundsPerYear < 1 || input.compoundsPerYear > 365) {
    throw new Error('Compounding periods per year must be from 1 to 365.')
  }
  return { name, institution, accountNumber, maturityInstruction: input.maturityInstruction.trim(), notes: input.notes.trim() }
}

export function validateFixedDepositClose(input: { date: string; interestPaise: number }): void {
  if (!isIsoDate(input.date)) throw new Error('Enter a valid closing date.')
  if (!Number.isSafeInteger(input.interestPaise) || input.interestPaise < 0) throw new Error('Interest cannot be negative.')
}

/** Validates a balance snapshot and returns it with the text fields trimmed. */
export function normalizeBalanceSnapshotInput(input: BalanceSnapshotInput) {
  if (!isIsoDate(input.date)) throw new Error('Enter a valid snapshot date.')
  if (!Number.isSafeInteger(input.reportedBalancePaise) || input.reportedBalancePaise < 0) {
    throw new Error('Reported balance cannot be negative.')
  }
  const source = input.source.trim()
  if (!source) throw new Error('Enter where this balance came from.')
  return { source, notes: input.notes.trim() }
}
