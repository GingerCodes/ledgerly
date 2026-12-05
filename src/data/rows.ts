import type { Database, SqlValue } from 'sql.js'
import type { Account, BalanceSnapshot, Category, FixedDeposit, Transaction } from '../domain/models'

export type SqlRow = Record<string, SqlValue | boolean>

export function readString(row: SqlRow, column: string): string {
  const value = row[column]
  if (typeof value !== 'string') throw new Error(`Database value "${column}" is not text.`)
  return value
}

export function readNullableString(row: SqlRow, column: string): string | null {
  const value = row[column]
  if (value === null || value === undefined) return null
  if (typeof value !== 'string') throw new Error(`Database value "${column}" is not text.`)
  return value
}

export function readInteger(row: SqlRow, column: string): number {
  const value = row[column]
  if (typeof value !== 'number' || !Number.isSafeInteger(value)) {
    throw new Error(`Database value "${column}" is not a safe integer.`)
  }
  return value
}

export function readBoolean(row: SqlRow, column: string): boolean {
  return readInteger(row, column) === 1
}

/** `currentBalancePaise` is not stored: the caller works it out (see src/domain/balances.ts). */
export function readAccount(row: SqlRow, currentBalancePaise = 0): Account {
  return {
    id: readString(row, 'id'),
    name: readString(row, 'name'),
    type: readString(row, 'type') as Account['type'],
    institution: readString(row, 'institution'),
    accountNumber: readString(row, 'account_number'),
    status: readString(row, 'status') as Account['status'],
    openingDate: readString(row, 'opening_date'),
    openingBalancePaise: readInteger(row, 'opening_balance_paise'),
    currentBalancePaise,
    createdAt: readString(row, 'created_at'),
    updatedAt: readString(row, 'updated_at'),
  }
}

export function readCategory(row: SqlRow): Category {
  return {
    id: readString(row, 'id'),
    name: readString(row, 'name'),
    parentCategoryId: readNullableString(row, 'parent_category_id'),
    active: readBoolean(row, 'active'),
  }
}

export function readTransaction(row: SqlRow): Transaction {
  return {
    id: readString(row, 'id'),
    date: readString(row, 'date'),
    type: readString(row, 'type') as Transaction['type'],
    accountId: readNullableString(row, 'account_id'),
    fromAccountId: readNullableString(row, 'from_account_id'),
    toAccountId: readNullableString(row, 'to_account_id'),
    description: readString(row, 'description'),
    amountPaise: readInteger(row, 'amount_paise'),
    categoryId: readNullableString(row, 'category_id'),
    notes: readString(row, 'notes'),
    createdAt: readString(row, 'created_at'),
    updatedAt: readString(row, 'updated_at'),
  }
}

export function readFixedDeposit(row: SqlRow): FixedDeposit {
  return {
    id: readString(row, 'id'),
    name: String(row['name'] ?? ''),
    institution: readString(row, 'institution'),
    accountNumber: readString(row, 'account_number'),
    principalPaise: readInteger(row, 'principal_paise'),
    startDate: readString(row, 'start_date'),
    maturityDate: readString(row, 'maturity_date'),
    annualRateBasisPoints: readInteger(row, 'annual_rate_basis_points'),
    interestType: readString(row, 'interest_type') as FixedDeposit['interestType'],
    compoundsPerYear: readInteger(row, 'compounds_per_year'),
    linkedAccountId: readNullableString(row, 'linked_account_id'),
    fundingAccountId: readNullableString(row, 'funding_account_id'),
    closedDate: readNullableString(row, 'closed_date'),
    principalReturned: Number(row['principal_returned'] ?? 0) === 1,
    maturityInstruction: readString(row, 'maturity_instruction'),
    status: readString(row, 'status') as FixedDeposit['status'],
    notes: readString(row, 'notes'),
    createdAt: readString(row, 'created_at'),
    updatedAt: readString(row, 'updated_at'),
  }
}

/** `calculatedBalancePaise` is not stored: the caller works it out (see src/domain/balances.ts). */
export function readBalanceSnapshot(row: SqlRow, calculatedBalancePaise = 0): BalanceSnapshot {
  return {
    id: readString(row, 'id'),
    accountId: readString(row, 'account_id'),
    date: readString(row, 'date'),
    reportedBalancePaise: readInteger(row, 'reported_balance_paise'),
    calculatedBalancePaise,
    source: readString(row, 'source'),
    notes: readString(row, 'notes'),
    createdAt: readString(row, 'created_at'),
  }
}

export function currentTime(): string {
  return new Date().toISOString()
}

export function newId(): string {
  return crypto.randomUUID()
}

/** Runs a query and returns every row as an object. */
export function queryRows(database: Database, sql: string, params: SqlValue[] = []): SqlRow[] {
  const statement = database.prepare(sql, params)
  try {
    const rows: SqlRow[] = []
    while (statement.step()) rows.push(statement.getAsObject())
    return rows
  } finally {
    statement.free()
  }
}
