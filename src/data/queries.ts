import type { Database, SqlValue } from 'sql.js'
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

export function getAccounts(database: Database): Account[] {
  return queryRows(database,
    `SELECT a.*,
      a.opening_balance_paise - COALESCE((SELECT SUM(f.principal_paise) FROM fixed_deposits f WHERE f.funding_account_id = a.id), 0) + COALESCE((SELECT SUM(f.principal_paise) FROM fixed_deposits f WHERE f.status = 'closed' AND (f.funding_account_id IS NOT NULL OR f.principal_returned = 1) AND COALESCE(f.linked_account_id, f.funding_account_id) = a.id), 0) + COALESCE(SUM(
        CASE
          WHEN t.type = 'income' AND t.account_id = a.id THEN t.amount_paise
          WHEN t.type = 'expense' AND t.account_id = a.id THEN -t.amount_paise
          WHEN t.type = 'transfer' AND t.to_account_id = a.id THEN t.amount_paise
          WHEN t.type = 'transfer' AND t.from_account_id = a.id THEN -t.amount_paise
          ELSE 0
        END
      ), 0) AS current_balance_paise
     FROM accounts a
     LEFT JOIN transactions t
       ON t.account_id = a.id OR t.from_account_id = a.id OR t.to_account_id = a.id
     GROUP BY a.id
     ORDER BY CASE WHEN a.id = 'CASH' THEN 0 ELSE 1 END, a.name`,
  ).map(readAccount)
}

export function getCategories(database: Database): Category[] {
  return categoryTreeOrder(queryRows(database,
    'SELECT id, name, parent_category_id, active FROM categories ORDER BY name',
  ).map(readCategory))
}

/** Transactions dated from `startDate` to `endDate` inclusive (ISO dates), newest first, optionally of one `type` and matching a text search. */
export function getTransactions(database: Database, startDate: string, endDate: string, search = '', type: TransactionType | null = null): Transaction[] {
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
  return queryRows(database,
    `SELECT * FROM transactions
     WHERE date BETWEEN ? AND ?${typeClause}${searchClause}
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

export function getBalanceSnapshots(database: Database): BalanceSnapshot[] {
  return queryRows(database,
    `SELECT s.*,
      a.opening_balance_paise - COALESCE((
        SELECT SUM(f.principal_paise) FROM fixed_deposits f
        WHERE f.funding_account_id = s.account_id AND f.start_date <= s.date
      ), 0) + COALESCE((
        SELECT SUM(f.principal_paise) FROM fixed_deposits f
        WHERE f.status = 'closed' AND (f.funding_account_id IS NOT NULL OR f.principal_returned = 1)
          AND COALESCE(f.linked_account_id, f.funding_account_id) = s.account_id
          AND COALESCE(f.closed_date, substr(f.updated_at, 1, 10)) <= s.date
      ), 0) + COALESCE((
        SELECT SUM(
          CASE
            WHEN t.type = 'income' AND t.account_id = s.account_id THEN t.amount_paise
            WHEN t.type = 'expense' AND t.account_id = s.account_id THEN -t.amount_paise
            WHEN t.type = 'transfer' AND t.to_account_id = s.account_id THEN t.amount_paise
            WHEN t.type = 'transfer' AND t.from_account_id = s.account_id THEN -t.amount_paise
            ELSE 0
          END
        )
        FROM transactions t
        WHERE t.date <= s.date
          AND (t.account_id = s.account_id
            OR t.from_account_id = s.account_id
            OR t.to_account_id = s.account_id)
      ), 0) AS calculated_balance_paise
     FROM balance_snapshots s
     JOIN accounts a ON a.id = s.account_id
     ORDER BY s.date DESC, s.created_at DESC`,
  ).map(readBalanceSnapshot)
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
