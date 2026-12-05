import type { Database } from 'sql.js'
import { maskAccountNumber } from '../lib/format'
import {
  accountLabel,
  type BalanceSnapshotInput,
  type FixedDepositInput,
  type ImportedTransaction,
  type TransactionInput,
} from '../domain/models'
import { getAccounts } from './queries'
import { currentTime, newId, queryRows, readNullableString, readString, readTransaction } from './rows'

/**
 * The SQL that changes data, one function per change. Each takes the open database and input that has already been
 * validated (see src/domain/validation.ts) and runs inside the write queue of FinanceDatabase, which handles the
 * transaction, the rollback and saving to the server.
 */

export function writeSavingsAccount(
  database: Database,
  input: { id?: string; openingDate: string; openingBalancePaise: number },
  fields: { name: string; institution: string; accountNumber: string },
): string {
  const id = input.id ?? newId()
  const now = currentTime()
  const { name, institution, accountNumber } = fields
  if (input.id) {
    const changed = database.run(
      `UPDATE accounts SET name = ?, institution = ?, account_number = ?,
        opening_date = ?, opening_balance_paise = ?, updated_at = ?
       WHERE id = ? AND type = 'savings'`,
      [name, institution, accountNumber, input.openingDate, input.openingBalancePaise, now, id],
    ).getRowsModified()
    if (changed !== 1) throw new Error('Savings account was not found.')
  } else {
    database.run(
      `INSERT INTO accounts
        (id, name, type, institution, account_number, status, opening_date,
         opening_balance_paise, created_at, updated_at)
       VALUES (?, ?, 'savings', ?, ?, 'active', ?, ?, ?, ?)`,
      [id, name, institution, accountNumber, input.openingDate, input.openingBalancePaise, now, now],
    )
  }
  return id
}

export function writeCategory(
  database: Database,
  input: { id?: string; parentCategoryId: string | null },
  name: string,
): string {
  const id = input.id ?? newId()
  if (input.id) {
    let parentId = input.parentCategoryId
    while (parentId) {
      if (parentId === id) throw new Error('A category cannot be its own descendant.')
      const parent = queryRows(database, 'SELECT parent_category_id FROM categories WHERE id = ?', [parentId])[0]
      parentId = parent ? readNullableString(parent, 'parent_category_id') : null
    }
    const changed = database.run(
      `UPDATE categories SET name = ?, parent_category_id = ? WHERE id = ?`,
      [name, input.parentCategoryId, id],
    ).getRowsModified()
    if (changed !== 1) throw new Error('Category was not found.')
  } else {
    database.run(
      `INSERT INTO categories (id, name, parent_category_id, active) VALUES (?, ?, ?, 1)`,
      [id, name, input.parentCategoryId],
    )
  }
  return id
}

export function writeCategoryActive(database: Database, id: string, active: boolean): void {
  const changed = database.run(
    'UPDATE categories SET active = ? WHERE id = ?',
    [active ? 1 : 0, id],
  ).getRowsModified()
  if (changed !== 1) throw new Error('Category was not found.')
}

/** Inserts or updates a transaction; an update also records which fields changed, and why. */
export function writeTransaction(database: Database, input: TransactionInput, reason: string): string {
  const id = input.id ?? newId()
  const now = currentTime()
  const normalizedInput = {
    ...input,
    description: input.description.trim(),
    notes: input.notes.trim(),
  }

  if (input.id) {
    const previous = queryRows(database, 'SELECT * FROM transactions WHERE id = ?', [id])[0]
    if (!previous) throw new Error('Transaction was not found.')
    const previousTransaction = readTransaction(previous)
    database.run(
      `UPDATE transactions SET date = ?, type = ?, account_id = ?,
        from_account_id = ?, to_account_id = ?, description = ?,
        amount_paise = ?, category_id = ?, notes = ?, updated_at = ?
       WHERE id = ?`,
      [
        normalizedInput.date,
        normalizedInput.type,
        normalizedInput.accountId,
        normalizedInput.fromAccountId,
        normalizedInput.toAccountId,
        normalizedInput.description,
        normalizedInput.amountPaise,
        normalizedInput.categoryId,
        normalizedInput.notes,
        now,
        id,
      ],
    )
    const current = { ...normalizedInput, id }
    const changedFields: Record<string, { before: unknown; after: unknown }> = {}
    for (const key of [
      'date',
      'type',
      'accountId',
      'fromAccountId',
      'toAccountId',
      'description',
      'amountPaise',
      'categoryId',
      'notes',
    ] as const) {
      if (previousTransaction[key] !== current[key]) {
        changedFields[key] = { before: previousTransaction[key], after: current[key] }
      }
    }
    if (Object.keys(changedFields).length > 0) {
      database.run(
        `INSERT INTO transaction_changes (id, transaction_id, changed_at, reason, changed_fields_json)
         VALUES (?, ?, ?, ?, ?)`,
        [newId(), id, now, reason.trim(), JSON.stringify(changedFields)],
      )
    }
  } else {
    database.run(
      `INSERT INTO transactions
        (id, date, type, account_id, from_account_id, to_account_id, description,
         amount_paise, category_id, notes, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        id,
        normalizedInput.date,
        normalizedInput.type,
        normalizedInput.accountId,
        normalizedInput.fromAccountId,
        normalizedInput.toAccountId,
        normalizedInput.description,
        normalizedInput.amountPaise,
        normalizedInput.categoryId,
        normalizedInput.notes,
        now,
        now,
      ],
    )
  }
  return id
}

export function writeFixedDeposit(
  database: Database,
  input: FixedDepositInput,
  fields: { name: string; institution: string; accountNumber: string; maturityInstruction: string; notes: string },
): string {
  const id = input.id ?? newId()
  const now = currentTime()
  if (input.fundingAccountId) {
    const funding = queryRows(database, 'SELECT type, status FROM accounts WHERE id = ?', [input.fundingAccountId])[0]
    if (!funding || readString(funding, 'type') !== 'savings' || readString(funding, 'status') !== 'active') {
      throw new Error('Choose an active savings account to fund this deposit.')
    }
  }
  // No source account is allowed: a deposit that started before the user began using the app has no debit to record.
  const existing = input.id
    ? queryRows(database, 'SELECT created_at FROM fixed_deposits WHERE id = ?', [id])[0]
    : undefined
  if (input.id && !existing) throw new Error('Fixed deposit was not found.')
  const createdAt = existing ? readString(existing, 'created_at') : now
  database.run(
    `INSERT INTO fixed_deposits
      (id, name, institution, account_number, principal_paise, start_date, maturity_date,
       annual_rate_basis_points, interest_type, compounds_per_year, linked_account_id,
       funding_account_id, maturity_instruction, status, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?, ?)
     ON CONFLICT(id) DO UPDATE SET
       name = excluded.name,
       institution = excluded.institution,
       account_number = excluded.account_number,
       principal_paise = excluded.principal_paise,
       start_date = excluded.start_date,
       maturity_date = excluded.maturity_date,
       annual_rate_basis_points = excluded.annual_rate_basis_points,
       interest_type = excluded.interest_type,
       compounds_per_year = excluded.compounds_per_year,
       linked_account_id = excluded.linked_account_id,
       funding_account_id = excluded.funding_account_id,
       maturity_instruction = excluded.maturity_instruction,
       notes = excluded.notes,
       updated_at = excluded.updated_at`,
    [
      id,
      fields.name,
      fields.institution,
      fields.accountNumber,
      input.principalPaise,
      input.startDate,
      input.maturityDate,
      input.annualRateBasisPoints,
      input.interestType,
      input.compoundsPerYear,
      input.linkedAccountId,
      input.fundingAccountId,
      fields.maturityInstruction,
      fields.notes,
      createdAt,
      now,
    ],
  )
  // shortcut: the balance is checked as of today, not the FD start date. Backdated deposits can simply have no source account.
  const funding = input.fundingAccountId && getAccounts(database).find((account) => account.id === input.fundingAccountId)
  if (funding && funding.currentBalancePaise < 0) {
    throw new Error(`Not enough balance in ${accountLabel(funding)} to fund this deposit.`)
  }
  return id
}

/**
 * Closes a deposit. Its principal goes back to `accountId` (the balance rule counts it once the deposit is
 * closed) and any interest is recorded as income in that account on the closing date.
 */
export function writeFixedDepositClose(
  database: Database,
  id: string,
  input: { date: string; accountId: string; interestPaise: number; returnPrincipal?: boolean },
): void {
  const deposit = queryRows(database, 'SELECT institution, account_number, start_date, status, funding_account_id FROM fixed_deposits WHERE id = ?', [id])[0]
  if (!deposit || readString(deposit, 'status') === 'closed') throw new Error('Active fixed deposit was not found.')
  if (input.date < readString(deposit, 'start_date')) throw new Error('A deposit cannot close before it started.')
  const account = queryRows(database, 'SELECT type, status FROM accounts WHERE id = ?', [input.accountId])[0]
  if (!account || readString(account, 'type') !== 'savings' || readString(account, 'status') !== 'active') {
    throw new Error('Choose an active savings account to receive the money.')
  }

  const now = currentTime()
  database.run(
    `UPDATE fixed_deposits SET status = 'closed', closed_date = ?, linked_account_id = ?, principal_returned = ?, updated_at = ? WHERE id = ?`,
    // A funded deposit always gives its principal back; one with no source only does when the user says so.
    [input.date, input.accountId, !readNullableString(deposit, 'funding_account_id') && input.returnPrincipal ? 1 : 0, now, id],
  )
  if (input.interestPaise > 0) {
    database.run(
      `INSERT INTO transactions
        (id, date, type, account_id, from_account_id, to_account_id, description,
         amount_paise, category_id, notes, created_at, updated_at)
       VALUES (?, ?, 'income', ?, NULL, NULL, ?, ?, NULL, '', ?, ?)`,
      [newId(), input.date, input.accountId, `Interest on FD ${readString(deposit, 'institution')} ${maskAccountNumber(readString(deposit, 'account_number'))}`, input.interestPaise, now, now],
    )
  }
}

export function writeBalanceSnapshot(database: Database, input: BalanceSnapshotInput, fields: { source: string; notes: string }): string {
  const id = newId()
  database.run(
    `INSERT INTO balance_snapshots
      (id, account_id, date, reported_balance_paise, source, notes, created_at)
     VALUES (?, ?, ?, ?, ?, ?, ?)`,
    [
      id,
      input.accountId,
      input.date,
      input.reportedBalancePaise,
      fields.source,
      fields.notes,
      currentTime(),
    ],
  )
  return id
}

export function writeImportedTransactions(database: Database, rows: ImportedTransaction[]): void {
  const now = currentTime()
  const statement = database.prepare(
    `INSERT INTO transactions
      (id, date, type, account_id, from_account_id, to_account_id, description,
       amount_paise, category_id, notes, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
  )
  try {
    for (const { transaction } of rows) {
      statement.run([
        transaction.id,
        transaction.date,
        transaction.type,
        transaction.accountId,
        transaction.fromAccountId,
        transaction.toAccountId,
        transaction.description.trim(),
        transaction.amountPaise,
        transaction.categoryId,
        transaction.notes.trim(),
        now,
        now,
      ])
    }
  } finally {
    statement.free()
  }
}
