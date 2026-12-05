import type { Database, SqlValue } from 'sql.js'
import { accountBalances, type Movement } from '../domain/balances'
import {
  categoryTreeOrder,
  isIsoDate,
  type Account,
  type BalanceSnapshot,
  type Category,
  type FixedDeposit,
  type Transaction,
  type TransactionType,
  type YearSummary,
} from '../domain/models'
import {
  queryRows,
  readAccount,
  readBalanceSnapshot,
  readCategory,
  readFixedDeposit,
  readInteger,
  readNullableString,
  readString,
  readTransaction,
} from './rows'

/** Just the columns that move money: all a balance needs, without loading every transaction in full. */
function getMovements(database: Database): Movement[] {
  return queryRows(database, 'SELECT date, type, account_id, from_account_id, to_account_id, amount_paise FROM transactions').map((row) => ({
    date: readString(row, 'date'),
    type: readString(row, 'type') as TransactionType,
    accountId: readNullableString(row, 'account_id'),
    fromAccountId: readNullableString(row, 'from_account_id'),
    toAccountId: readNullableString(row, 'to_account_id'),
    amountPaise: readInteger(row, 'amount_paise'),
  }))
}

/** Accounts with their current balance, worked out by `accountBalances` (src/domain/balances.ts). */
export function getAccounts(database: Database): Account[] {
  const accounts = queryRows(database, `SELECT * FROM accounts ORDER BY CASE WHEN id = 'CASH' THEN 0 ELSE 1 END, name`).map((row) => readAccount(row))
  const balances = accountBalances(accounts, getMovements(database), getFixedDeposits(database))
  return accounts.map((account) => ({ ...account, currentBalancePaise: balances.get(account.id) ?? 0 }))
}

export function getCategories(database: Database): Category[] {
  return categoryTreeOrder(queryRows(database,
    'SELECT id, name, parent_category_id, active FROM categories ORDER BY name',
  ).map(readCategory))
}

/** Transactions in the period, optionally filtered by type, text and any account involved. */
export function getTransactions(database: Database, startDate: string, endDate: string, search = '', type: TransactionType | null = null, accountId: string | null = null): Transaction[] {
  const normalizedSearch = search.trim()
  const params: SqlValue[] = [startDate, endDate]
  let typeClause = ''
  if (type !== null) {
    typeClause = ' AND type = ?'
    params.push(type)
  }
  let searchClause = ''
  if (normalizedSearch) {
    searchClause = ' AND (description LIKE ? OR notes LIKE ?)'
    const query = `%${normalizedSearch}%`
    params.push(query, query)
  }
  let accountClause = ''
  if (accountId !== null) {
    accountClause = ' AND (account_id = ? OR from_account_id = ? OR to_account_id = ?)'
    params.push(accountId, accountId, accountId)
  }
  return queryRows(database,
    `SELECT * FROM transactions
     WHERE date BETWEEN ? AND ?${typeClause}${searchClause}${accountClause}
     ORDER BY date DESC, created_at DESC
     `,
    params,
  ).map(readTransaction)
}

export function getAllTransactions(database: Database): Transaction[] {
  return queryRows(database, 'SELECT * FROM transactions ORDER BY date DESC, created_at DESC').map(readTransaction)
}

/**
 * What the add-transaction form learns from: the latest transactions overall plus the latest of each type,
 * so a rarely used type (income) still has history to suggest categories from.
 */
export function getSuggestionTransactions(database: Database): Transaction[] {
  const byId = new Map<string, Transaction>()
  for (const item of getRecentTransactions(database, 500)) byId.set(item.id, item)
  for (const type of ['expense', 'income'] as const) {
    for (const item of queryRows(database, 'SELECT * FROM transactions WHERE type = ? ORDER BY date DESC, created_at DESC LIMIT 200', [type]).map(readTransaction)) byId.set(item.id, item)
  }
  return [...byId.values()]
}

export function getRecentTransactions(database: Database, limit: number): Transaction[] {
  return queryRows(database, 'SELECT * FROM transactions ORDER BY date DESC, created_at DESC LIMIT ?', [limit]).map(readTransaction)
}

export function getExpenseReportTransactions(database: Database, 
  startDate: string,
  endDate: string,
  categoryIds: string[] | null,
  accountId: string | null = null,
  /** Reports cover spending or earnings, one at a time; transfers are never part of a report. */
  type: 'expense' | 'income' = 'expense',
): Transaction[] {
  if (type !== 'expense' && type !== 'income') throw new Error('Reports cover expenses or income.')
  if (!isIsoDate(startDate) || !isIsoDate(endDate) || startDate > endDate) {
    throw new Error('Choose a valid report period with the start date on or before the end date.')
  }

  const params: SqlValue[] = [type, startDate, endDate]
  let categoryClause = ''
  if (categoryIds !== null) {
    if (categoryIds.length === 0) {
      categoryClause = ' AND category_id IS NULL'
    } else {
      categoryClause = ` AND category_id IN (${categoryIds.map(() => '?').join(', ')})`
      params.push(...categoryIds)
    }
  }

  let accountClause = ''
  if (accountId !== null) {
    accountClause = ' AND account_id = ?'
    params.push(accountId)
  }

  return queryRows(database,
    `SELECT * FROM transactions
     WHERE type = ? AND date BETWEEN ? AND ?${categoryClause}${accountClause}
     ORDER BY date DESC, created_at DESC`,
    params,
  ).map(readTransaction)
}

export function getFixedDeposits(database: Database): FixedDeposit[] {
  return queryRows(database,
    `SELECT * FROM fixed_deposits
     ORDER BY CASE status WHEN 'active' THEN 0 WHEN 'matured' THEN 1 ELSE 2 END,
       maturity_date`,
  ).map(readFixedDeposit)
}

/** Balance snapshots, each with the balance the app calculates for that account on that day (to compare with the reported one). */
export function getBalanceSnapshots(database: Database): BalanceSnapshot[] {
  const accounts = queryRows(database, 'SELECT id, opening_balance_paise FROM accounts').map((row) => ({
    id: readString(row, 'id'),
    openingBalancePaise: readInteger(row, 'opening_balance_paise'),
  }))
  const movements = getMovements(database)
  const deposits = getFixedDeposits(database)
  return queryRows(database, 'SELECT * FROM balance_snapshots ORDER BY date DESC, created_at DESC').map((row) => {
    const accountId = readString(row, 'account_id')
    const account = accounts.find((item) => item.id === accountId)
    const calculated = account ? accountBalances([account], movements, deposits, readString(row, 'date')).get(accountId) ?? 0 : 0
    return readBalanceSnapshot(row, calculated)
  })
}

/** Totals for transactions dated from `startDate` to `endDate` inclusive (ISO dates). */
export function getPeriodSummary(database: Database, startDate: string, endDate: string): YearSummary {
  const rows = queryRows(database,
    `SELECT type, category_id, SUM(amount_paise) AS amount_paise, COUNT(*) AS count
     FROM transactions
     WHERE date BETWEEN ? AND ?
     GROUP BY type, category_id`,
    [startDate, endDate],
  )
  const summary: YearSummary = {
    incomePaise: 0,
    expensePaise: 0,
    transferPaise: 0,
    transactionCount: 0,
    expensesByCategory: [],
  }
  for (const row of rows) {
    const type = readString(row, 'type')
    const amount = readInteger(row, 'amount_paise')
    const count = readInteger(row, 'count')
    summary.transactionCount += count
    if (type === 'income') summary.incomePaise += amount
    if (type === 'expense') {
      summary.expensePaise += amount
      summary.expensesByCategory.push({
        categoryId: readNullableString(row, 'category_id'),
        amountPaise: amount,
      })
    }
    if (type === 'transfer') summary.transferPaise += amount
  }
  return summary
}
